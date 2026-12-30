// Etapa 3 de la reunión con el dueño: factura adjunta en cada gasto (Drive,
// carpeta de la obra), presupuesto para el cliente y remito guardados como
// PDF en el Drive de la obra, y eCheq a 30 días (no saca plata hasta el
// débito, se ve en Pagos del viernes como "a cubrir"). App real contra el
// backend real simulado (con un Drive simulado).
const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright');
const {spawn}=require('child_process');
const dump=()=>fetch('http://127.0.0.1:8770/dump').then(r=>r.json()).then(d=>d.state);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0; const ok=(cond,msg)=>{console.log((cond?'  ✔ ':'  ✘ ')+msg); if(!cond) fails++;};
const cerca=(a,b)=>Math.abs(a-b)<0.02;
async function withServer(fn){
  const srv=spawn('node',[__dirname+'/gas-server.js',__dirname+'/seed.json'],{env:{...process.env,PORT:'8770'}});
  await new Promise(r=>srv.stdout.once('data',r));
  try{ await fn(); } finally { srv.kill(); await sleep(200); }
}
async function tab(b, ancho){
  const p=await b.newPage({viewport:{width:ancho||1366,height:900}}); p.on('dialog',d=>d.accept()); p.on('pageerror',e=>{console.log('   PAGEERROR',e.message); fails++;});
  await p.goto('file://'+__dirname+'/nuevo.html');
  await p.waitForFunction(()=>typeof bootCompleto!=='undefined'&&bootCompleto);
  await p.evaluate(()=>{ window.open=()=>({document:{write(h){ window.__impreso=h; }, close(){}}}); });
  await p.waitForTimeout(300);
  return p;
}
const esperarGuardado=async p=>{ await p.waitForTimeout(1200); await p.waitForFunction(()=>!hayGuardadoPendiente,null,{timeout:15000}); await p.waitForTimeout(200); };
const elegirCf=async(p,nombre)=>{ await p.click('#f-cf-concepto'); await p.fill('#f-cf-concepto',''); await p.type('#f-cf-concepto',nombre); await p.waitForTimeout(150); };
(async()=>{
  const b=await chromium.launch();
  await withServer(async()=>{
    const A=await tab(b);
    const hoy=await A.evaluate(()=>today());
    const mes=hoy.slice(0,7), mesSig=await A.evaluate(m=>sumarMeses(m,1),mes);
    const caja0=await A.evaluate(()=>state.caja);

    console.log('C1 — Costo fijo nuevo desde Cargar gasto');
    await A.evaluate(()=>openModalCompra(null,null,'fijo'));
    let v=await A.evaluate(()=>({cf:!document.getElementById('wrap-cf-concepto').classList.contains('hidden'), per:!document.getElementById('wrap-periodo').classList.contains('hidden'), det:document.getElementById('wrap-detalle').classList.contains('hidden')}));
    ok(v.cf && v.per && v.det, 'con tipo "Gasto fijo" aparecen "Costo fijo" y "Mes", sin el detalle libre');
    await elegirCf(A,'Alquiler galpón');
    ok(/nuevo/.test(await A.textContent('#cf-concepto-nota')), 'avisa que es un costo fijo nuevo');
    await A.evaluate((h)=>{ document.getElementById('f-unitario').value=250000; document.getElementById('f-sinfecha').checked=false; toggleFechaPago(); const f=document.getElementById('f-fechapago'); f.value=h; cfPeriodoDesdeFecha(); document.getElementById('f-salida').value='Transferencia Galicia'; onMedioPagoChange(); submitCompra(); }, hoy);
    let r=await A.evaluate(()=>{ const c=state.costosFijos.find(c=>c.nombre==='Alquiler galpón'); const p=state.pagos.find(p=>p.concepto==='Alquiler galpón'); return {c, p:{costoFijoId:p.costoFijoId, periodo:p.periodo, est:pagoEstado(p)}, caja:state.caja}; });
    ok(r.c && r.c.montoMensual===250000 && r.c.formaPago==='Transferencia Galicia', 'se crea el concepto en la grilla con ese monto y medio');
    ok(r.p.costoFijoId===r.c.id && r.p.periodo===mes && r.p.est==='pagado', 'el gasto queda atado al concepto y al mes, pagado');
    ok(cerca(r.caja, caja0-250000), 'descuenta caja');
    await A.evaluate(()=>{ state.pagosFilter='fijo'; showView('pagos'); renderAll(); });
    let html=await A.innerHTML('#pagos-costos-fijos');
    ok(/Alquiler galpón/.test(html) && /✓ pagado/.test(html) && !/Sin concepto fijo/.test(html), 'figura en la grilla como pagado (fila del concepto, no suelta)');

    console.log('C2 — Mes siguiente: elegir el existente');
    await A.evaluate(()=>openModalCompra(null,null,'fijo'));
    await elegirCf(A,'alquiler gal');
    const sug=await A.evaluate(()=>[...document.querySelectorAll('#combo-dropdown .combo-item')].map(x=>x.textContent));
    ok(sug.some(t=>/Alquiler galpón/.test(t)), 'al tipear sugiere el concepto ya cargado');
    await A.evaluate(()=>comboElegir(0));
    v=await A.evaluate(()=>({uni:+document.getElementById('f-unitario').value, sal:document.getElementById('f-salida').value, nota:document.getElementById('cf-concepto-nota').textContent}));
    ok(v.uni===250000 && v.sal==='Transferencia Galicia', 'se completa con el monto y la cuenta del mes anterior');
    ok(/último cargado/.test(v.nota), 'muestra el último monto cargado');
    const fSig=mesSig+'-05';
    await A.evaluate((f)=>{ document.getElementById('f-unitario').value=270000; document.getElementById('f-sinfecha').checked=false; toggleFechaPago(); document.getElementById('f-fechapago').value=f; cfPeriodoDesdeFecha(); submitCompra(); }, fSig);
    r=await A.evaluate(()=>({n:state.costosFijos.filter(c=>c.nombre==='Alquiler galpón').length, ref:state.costosFijos.find(c=>c.nombre==='Alquiler galpón').montoMensual, ps:state.pagos.filter(p=>p.concepto==='Alquiler galpón').map(p=>({per:p.periodo, est:pagoEstado(p), m:p.monto}))}));
    ok(r.n===1, 'no se duplica el concepto');
    ok(r.ps.length===2 && r.ps.some(p=>p.per===mesSig && p.est==='programado' && p.m===270000), 'el del mes siguiente queda en su mes, programado, con el monto modificado');
    ok(r.ref===270000, 'la referencia de la grilla pasa al último monto');
    await A.evaluate(()=>renderAll());
    html=await A.innerHTML('#pagos-costos-fijos');
    const fila=await A.evaluate(()=>{ const tr=[...document.querySelectorAll('#pagos-costos-fijos tbody tr')].find(t=>/Alquiler galpón/.test(t.textContent)); return [...tr.querySelectorAll('td')].map(td=>td.textContent); });
    ok(/✓ pagado/.test(fila[1]) && /programado/.test(fila[2]), 'en la grilla figuran los dos meses (pagado y programado)');

    console.log('C3 — Mes distinto a la fecha y aviso de carga doble');
    let confirmMsg=null;
    A.removeAllListeners('dialog'); A.on('dialog',d=>{ confirmMsg=d.message(); d.dismiss(); });
    await A.evaluate((m)=>{ openModalCompra(null,null,'fijo'); document.getElementById('f-cf-concepto').value='Alquiler galpón'; onCfConceptoInput(); document.getElementById('f-periodo').value=m; submitCompra(); }, mes);
    ok(confirmMsg && /ya tiene un gasto/.test(confirmMsg), 'avisa si ese concepto ya tiene un gasto en ese mes');
    ok(await A.evaluate(()=>state.pagos.filter(p=>p.concepto==='Alquiler galpón').length)===2, 'Cancelar no guarda nada');
    A.removeAllListeners('dialog'); A.on('dialog',d=>d.accept());
    await A.evaluate(()=>closeModal());
    // pago en enero del mes de diciembre: mes elegido a mano
    await A.evaluate(({f,m})=>{ openModalCompra(null,null,'fijo'); document.getElementById('f-cf-concepto').value='Contador'; onCfConceptoInput(); document.getElementById('f-unitario').value=90000; document.getElementById('f-sinfecha').checked=false; toggleFechaPago(); const fp=document.getElementById('f-fechapago'); fp.value=f; cfPeriodoDesdeFecha(); const per=document.getElementById('f-periodo'); per.value=m; per.dataset.tocado='1'; cfPeriodoDesdeFecha(); submitCompra(); }, {f:fSig, m:mes});
    ok(await A.evaluate((m)=>state.pagos.find(p=>p.concepto==='Contador').periodo===m, mes), 'el mes elegido a mano se respeta aunque la fecha de pago sea del mes siguiente');

    console.log('C4 — Gasto viejo sin concepto');
    await A.evaluate((h)=>{ state.pagos.push({id:'pviejo', tipo:'fijo', obraId:null, categoria:'servicios', concepto:'Internet Fibertel', cantidad:1, unitario:40000, ivaAplica:true, monto:48400, proveedorId:null, numeroFactura:null, numeroOC:null, fechaFactura:h, formaPago:'Efectivo', fechaPago:null, origenFondo:null, pagosRealizados:[]}); renderAll(); }, hoy);
    await A.evaluate(()=>openModalCompra(null,null,'fijo'));
    await elegirCf(A,'Internet Fibertel');
    v=await A.evaluate(()=>({uni:+document.getElementById('f-unitario').value, iva:document.getElementById('f-iva').checked, nota:document.getElementById('cf-concepto-nota').textContent}));
    ok(v.uni===40000 && v.iva, 'un nombre de un gasto viejo (fila suelta) se sugiere y completa sus datos');
    ok(/pasan a su fila/.test(v.nota), 'avisa que los anteriores pasan a la fila del concepto');
    await A.evaluate((m)=>{ document.getElementById('f-periodo').value=m; document.getElementById('f-periodo').dataset.tocado='1'; submitCompra(); }, mesSig);
    await A.evaluate(()=>renderAll());
    html=await A.innerHTML('#pagos-costos-fijos');
    ok(!/Sin concepto fijo/.test(html), 'el gasto viejo pasa a la fila del concepto nuevo');
    // editar el gasto viejo: aparece con su nombre y se le puede atar
    await A.evaluate(()=>openModalCompra(null,'pviejo'));
    v=await A.evaluate(()=>({cf:document.getElementById('f-cf-concepto').value, per:document.getElementById('f-periodo').value}));
    ok(v.cf==='Internet Fibertel' && v.per===hoy.slice(0,7), 'al editar un gasto fijo viejo se ve su concepto y su mes');
    await A.evaluate(()=>submitCompra('pviejo'));
    r=await A.evaluate(()=>{ const p=state.pagos.find(x=>x.id==='pviejo'); return {id:p.costoFijoId, c:state.costosFijos.find(c=>c.nombre==='Internet Fibertel').id, caja:state.caja, est:pagoEstado(p)}; });
    ok(r.id===r.c && r.est!=='pagado' && r.est!=='programado', 'al guardarlo queda atado al concepto, sin pagar nada');

    console.log('C5 — Fijos automáticos y otros tipos sin cambios');
    await A.evaluate((m)=>{ openModalPagoQuincena(m,1); document.getElementById('f-pq-monto').value=100000; }, mes);
    const qId=await A.evaluate((m)=>{ const b=modalEl.querySelector('.modal-actions .btn-primary'); b.click(); const p=getPagoQuincena(m,1); return p&&p.id; }, mes);
    if(qId){
      await A.evaluate((id)=>openModalCompra(null,id), qId);
      v=await A.evaluate(()=>({cf:document.getElementById('wrap-cf-concepto').classList.contains('hidden'), det:!document.getElementById('wrap-detalle').classList.contains('hidden')}));
      ok(v.cf && v.det, 'editar una quincena de jornales sigue con el detalle (sin elegir concepto)');
      await A.evaluate((id)=>submitCompra(id), qId);
      ok(await A.evaluate((id)=>state.pagos.find(p=>p.id===id).costoFijoId==='jornales-1', qId), 'la quincena sigue atada a su fila');
    } else ok(false,'no se pudo registrar la quincena');
    await A.evaluate(()=>{ openModalCompra(null,null,'fijo'); document.getElementById('f-tipo').value='variable'; onTipoPagoChange(); });
    v=await A.evaluate(()=>({cf:document.getElementById('wrap-cf-concepto').classList.contains('hidden'), det:!document.getElementById('wrap-detalle').classList.contains('hidden')}));
    ok(v.cf && v.det, 'un gasto variable sigue con el detalle libre');
    await A.evaluate(()=>{ document.getElementById('f-concepto').value='Herramienta'; document.getElementById('f-unitario').value=1000; submitCompra(); });
    ok(await A.evaluate(()=>!state.pagos.find(p=>p.concepto==='Herramienta').costoFijoId), 'y no queda atado a ningún concepto');
    // pasar un fijo a variable lo desata
    const idCont=await A.evaluate(()=>state.pagos.find(p=>p.concepto==='Contador').id);
    await A.evaluate((id)=>{ openModalCompra(null,id); document.getElementById('f-tipo').value='variable'; onTipoPagoChange(); submitCompra(id); }, idCont);
    ok(await A.evaluate((id)=>!state.pagos.find(p=>p.id===id).costoFijoId, idCont), 'pasar un gasto fijo a variable lo saca de la grilla');

    console.log('C6 — Guardado y otra pestaña');
    await esperarGuardado(A);
    const s=await dump();
    ok(s.pagos.filter(p=>p.concepto==='Alquiler galpón' && p.costoFijoId && p.periodo).length===2, 'concepto y mes quedan guardados en la planilla');
    ok(s.costosFijos.some(c=>c.nombre==='Alquiler galpón' && c.montoMensual===270000), 'el concepto y su referencia quedan guardados');
    const B=await tab(b);
    await B.evaluate(()=>{ state.pagosFilter='fijo'; showView('pagos'); renderAll(); });
    const filaB=await B.evaluate(()=>{ const tr=[...document.querySelectorAll('#pagos-costos-fijos tbody tr')].find(t=>/Alquiler galpón/.test(t.textContent)); return tr?[...tr.querySelectorAll('td')].map(td=>td.textContent):[]; });
    ok(/✓ pagado/.test(filaB[1]||'') && /programado/.test(filaB[2]||''), 'otra pestaña ve los dos meses en la grilla');

    console.log('C7 — Celular');
    const M=await tab(b,390);
    await M.evaluate(()=>openModalCompra(null,null,'fijo'));
    const ancho=await M.evaluate(()=>({sw:document.querySelector('.modal').scrollWidth, cw:document.querySelector('.modal').clientWidth}));
    ok(ancho.sw<=ancho.cw+1, 'a 390px el formulario no se desborda');
  });
  await b.close();
  console.log(fails?`\n${fails} FALLAS`:'\nTODO OK');
  process.exit(fails?1:0);
})();
