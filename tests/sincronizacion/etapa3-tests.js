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
const drive=()=>fetch('http://127.0.0.1:8770/drive').then(r=>r.json());
const fs=require('fs'), os=require('os'), path=require('path');
const tmpPdf=path.join(os.tmpdir(),'factura-prueba.pdf'); fs.writeFileSync(tmpPdf,'%PDF-1.4 factura de prueba');
(async()=>{
  const b=await chromium.launch();
  await withServer(async()=>{
    const A=await tab(b);
    const hoy=await A.evaluate(()=>today());
    console.log('H1 — Factura adjunta en el gasto');
    await A.evaluate(()=>{ openModalCompra('ob1'); document.getElementById('f-concepto').value='Lana de vidrio'; document.getElementById('f-unitario').value=50000; });
    ok(await A.evaluate(()=>!!document.getElementById('f-fact-file')), 'el formulario tiene el campo para subir la factura');
    await A.setInputFiles('#f-fact-file', tmpPdf);
    await A.evaluate(()=>{ const h=document.getElementById('f-obra'); if(h && !h.value) h.value='ob1'; submitCompra(); });
    await A.waitForFunction(()=>state.pagos.some(p=>p.concepto==='Lana de vidrio' && p.facturaUrl), null, {timeout:10000});
    let d=await drive();
    ok(d.archivos.some(f=>f.carpeta==='raiz/748' && f.nombre==='factura-prueba.pdf'), 'la factura queda en Drive, en la carpeta de la obra 748');
    await A.evaluate(()=>{ state.pagosFilter='apagar'; showView('pagos'); renderAll(); });
    let html=await A.innerHTML('#pagos-apagar');
    ok(/📎 Factura/.test(html), 'A pagar muestra el link a la factura');
    await A.evaluate(()=>{ openModalCompra(null,null,'fijo'); document.getElementById('f-concepto').value='Internet'; document.getElementById('f-unitario').value=30000; submitCompra(); });
    html=await A.innerHTML('#pagos-apagar');
    ok(/Sin factura · subir/.test(html), 'un gasto sin factura se marca "Sin factura · subir"');
    const idInt=await A.evaluate(()=>state.pagos.find(p=>p.concepto==='Internet').id);
    await A.evaluate((id)=>openModalSubirFactura(id), idInt);
    await A.setInputFiles('#f-fact-file', tmpPdf);
    await A.evaluate(()=>modalEl.querySelector('.modal-actions .btn-primary').click());
    await A.waitForFunction((id)=>!!state.pagos.find(p=>p.id===id).facturaUrl, idInt, {timeout:10000});
    d=await drive();
    ok(d.archivos.some(f=>f.carpeta==='raiz/Facturas de gastos'), 'la de un gasto sin obra va a "Facturas de gastos"');
    await esperarGuardado(A);
    let s=await dump();
    ok(s.pagos.filter(p=>p.facturaUrl).length===2, 'el link queda guardado en la planilla');
    // una pestaña con la versión vieja (sin facturaUrl) no lo borra
    const viejo=JSON.parse(JSON.stringify(s)); viejo.pagos.forEach(p=>delete p.facturaUrl);
    await fetch('http://127.0.0.1:8770/raw-post',{method:'POST',body:JSON.stringify({secret:'test',state:viejo})});
    s=await dump();
    ok(s.pagos.filter(p=>p.facturaUrl).length===2, 'una pestaña con la versión vieja no borra los links');
    await A.evaluate(()=>refrescarDesdeServidor && refrescarDesdeServidor()).catch(()=>{});

    console.log('H2 — eCheq a 30 días');
    await A.evaluate(()=>{ openModalCompra(null,null,'fijo'); document.getElementById('f-concepto').value='Alquiler galpón'; document.getElementById('f-unitario').value=100000; submitCompra(); });
    const idAlq=await A.evaluate(()=>state.pagos.find(p=>p.concepto==='Alquiler galpón').id);
    const caja0=await A.evaluate(()=>state.caja);
    await A.evaluate((id)=>{ openModalFinalizarPago(id); const s=document.getElementById('f-salida'); s.value='eCheq Galicia'; onMedioPagoChange(); }, idAlq);
    let v=await A.evaluate(()=>({vis:!document.getElementById('wrap-debito').classList.contains('hidden'), deb:document.getElementById('f-debito').value, lbl:document.getElementById('lbl-fecha-pago').textContent}));
    ok(v.vis && v.deb===await A.evaluate((h)=>addDays(h,30),hoy) && /eCheq/.test(v.lbl), 'al elegir eCheq aparece la fecha de débito (a 30 días)');
    await A.evaluate((id)=>submitFinalizarPago(id), idAlq);
    let r=await A.evaluate((id)=>{ const p=state.pagos.find(x=>x.id===id); return {caja:state.caja, aPagar:pagoSaldoAPagar(p), est:pagoEstadoInfo(pagoEstado(p),p).txt, pr:p.pagosRealizados}; }, idAlq);
    ok(cerca(r.caja,caja0), 'entregar el eCheq no saca plata de la caja');
    ok(r.aPagar===0 && /eCheq — se debita/.test(r.est), 'la factura queda cubierta: "eCheq — se debita dd/mm"');
    ok(r.pr.length===1 && r.pr[0].echeq && r.pr[0].emitido===hoy && r.pr[0].aplicado===false, 'se registra con fecha de entrega y de débito');
    html=await A.innerHTML('#pagos-apagar');
    ok(!/Alquiler galpón/.test(html), 'ya no figura en A pagar');
    // factura pagada en parte con eCheq y el resto por transferencia
    await A.evaluate(()=>{ openModalCompra(null,null,'fijo'); document.getElementById('f-concepto').value='Seguro'; document.getElementById('f-unitario').value=300000; submitCompra(); });
    const idSeg=await A.evaluate(()=>state.pagos.find(p=>p.concepto==='Seguro').id);
    await A.evaluate((id)=>{ openModalFinalizarPago(id); document.getElementById('f-monto').value=100000; const s=document.getElementById('f-salida'); s.value='eCheq BBVA'; onMedioPagoChange(); submitFinalizarPago(id); }, idSeg);
    await A.evaluate((id)=>openModalFinalizarPago(id), idSeg);
    v=await A.evaluate(()=>+document.getElementById('f-monto').value);
    ok(cerca(v,200000), 'al pagar el resto propone solo lo que falta (200.000)');
    await A.evaluate((id)=>{ const s=document.getElementById('f-salida'); s.value='Transferencia Galicia'; onMedioPagoChange(); submitFinalizarPago(id); }, idSeg);
    r=await A.evaluate((id)=>{ const p=state.pagos.find(x=>x.id===id); return {caja:state.caja, aPagar:pagoSaldoAPagar(p), n:p.pagosRealizados.length, ech:p.pagosRealizados.filter(x=>x.echeq).length}; }, idSeg);
    ok(cerca(r.caja,caja0-200000) && r.aPagar===0 && r.n===2 && r.ech===1, 'la transferencia sale de caja y el eCheq sigue vigente');

    console.log('H3 — Pagos del viernes');
    await A.evaluate((h)=>{ state.pagosFilter='viernes'; showView('pagos'); renderAll(); pvSetFecha(h); pvState.saldos['banco-galicia']=500000; pvState.saldos['banco-bbva']=50000; renderPagosViernes(); }, hoy);
    html=await A.evaluate(()=>pvHojaHtml(true));
    ok(/eCheq entregados hoy/.test(html) && /Alquiler galpón/.test(html), 'muestra los eCheq entregados ese día');
    ok(/eCheq a cubrir/.test(html), 'muestra los eCheq a cubrir en los próximos 30 días');
    const saldos=html.slice(html.indexOf('pv-echeq-saldos'));
    ok(/Banco Galicia[\s\S]*300\.000,00[\s\S]*− \$ 100\.000,00[\s\S]*200\.000,00/.test(saldos), 'Galicia: 500.000 − 200.000 del día = 300.000, − 100.000 de eCheq = 200.000');
    ok(/Banco BBVA[\s\S]*50\.000,00[\s\S]*− \$ 100\.000,00[\s\S]*pv-neg/.test(saldos), 'BBVA no alcanza para cubrir su eCheq: queda en rojo');
    const totalDia=await A.evaluate((h)=>pagosDelViernes(h).filter(p=>!p.echeq).reduce((a,p)=>a+p.monto,0), hoy);
    ok(cerca(totalDia,200000), 'los eCheq entregados no suman a los pagos del día');
    const deb=await A.evaluate(()=>addDays(today(),30));
    html=await A.evaluate((d)=>{ pvSetFecha(d); return pvHojaHtml(true); }, deb);
    ok(/Débito de eCheq \(hoy\)/.test(html), 'el día del débito figura como "Débito de eCheq (hoy)" y sale de ese banco');
    await A.evaluate(()=>imprimirPagosViernes());
    ok(/eCheq/.test(await A.evaluate(()=>window.__impreso)), 'el PDF de la hoja incluye los eCheq');

    console.log('H4 — Débito y guardado');
    await A.evaluate((id)=>{ const p=state.pagos.find(x=>x.id===id); p.pagosRealizados[0].fecha=addDays(today(),-1); reconciliarPagosProgramados(); renderAll(); }, idAlq);
    r=await A.evaluate((id)=>{ const p=state.pagos.find(x=>x.id===id); return {caja:state.caja, est:pagoEstado(p)}; }, idAlq);
    ok(cerca(r.caja,caja0-300000) && r.est==='pagado', 'llegada la fecha de débito, se descuenta de caja y queda pagado');
    await esperarGuardado(A);
    s=await dump();
    const seg=s.pagos.find(p=>p.concepto==='Seguro');
    ok(seg.pagosRealizados.some(x=>x.echeq && x.formaPago==='eCheq BBVA' && x.emitido===hoy), 'el eCheq queda guardado en la planilla');
    const B=await tab(b);
    ok(await B.evaluate(()=>{ const p=state.pagos.find(x=>x.concepto==='Seguro'); return pagoSaldoAPagar(p)===0 && /eCheq/.test(pagoEstadoInfo(pagoEstado(p),p).txt) || pagoEstado(p)==='parcial'; }), 'otra pestaña lo ve igual');
    await A.evaluate((id)=>revertirPago(id), idSeg);
    r=await A.evaluate((id)=>{ const p=state.pagos.find(x=>x.id===id); return {caja:state.caja, n:(p.pagosRealizados||[]).length}; }, idSeg);
    ok(cerca(r.caja,caja0-100000) && r.n===0, 'revertir devuelve lo transferido y anula el eCheq sin debitar');

    console.log('H5 — Presupuesto y remito en el Drive de la obra');
    await A.evaluate(()=>{ openPresupuestoCliente('ob1'); pcState.datos.items[0].descripcion='AISLACION DIAM 2"'; pcState.datos.items[0].ref=1000; pcState.datos.items[0].cantidad=10; });
    ok(await A.evaluate(()=>!!document.getElementById('pc-btn-drive')), 'botón "Guardar en Drive" en el presupuesto');
    await A.evaluate(()=>pcGuardarEnDrive());
    await A.waitForFunction(()=>(getObra('ob1').documentos||[]).some(d=>d.tipo==='presupuesto'), null, {timeout:10000});
    d=await drive();
    const fp=d.archivos.find(f=>f.carpeta==='raiz/748' && /^Presupuesto 748/.test(f.nombre));
    ok(fp && fp.mime==='application/pdf' && /AISLACION DIAM 2/.test(fp.html||''), 'el PDF del presupuesto queda en la carpeta de la obra');
    await A.evaluate(()=>{ openModalRemito('ob1'); document.getElementById('rm-numero').value='X-0001-00000600'; submitRemito('ob1','drive'); });
    await A.waitForFunction(()=>(getObra('ob1').documentos||[]).some(d=>d.tipo==='remito'), null, {timeout:10000});
    d=await drive();
    ok(d.archivos.some(f=>f.carpeta==='raiz/748' && /Remito X-0001-00000600/.test(f.nombre)), 'el remito también');
    ok(Object.keys(d.carpetas).filter(k=>k==='raiz/748').length===1, 'reusa la misma carpeta de la obra (no crea otra)');
    await esperarGuardado(A);
    s=await dump();
    ok(s.obras.find(o=>o.id==='ob1').documentos.filter(x=>x.tipo==='presupuesto'||x.tipo==='remito').length===2, 'quedan en Documentos de la obra (planilla)');
    await A.evaluate(()=>{ openPresupuestoBuilder(); document.getElementById('pb-code').value='NUEVA'; openPresupuestoCliente('build'); pcGuardarEnDrive(); });
    await A.waitForTimeout(500);
    d=await drive();
    ok(!d.archivos.some(f=>/NUEVA/.test(f.nombre)), 'con una obra sin guardar no sube nada (avisa que primero se guarde)');

    console.log('H6 — Celular');
    const C=await tab(b,390);
    await C.evaluate(()=>{ state.pagosFilter='apagar'; showView('pagos'); renderAll(); });
    await C.waitForTimeout(300);
    ok(await C.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1), 'A pagar a 390px no se desborda');
  });
  await b.close();
  console.log(fails?`\n${fails} FALLAS`:'\nTODO OK');
  process.exit(fails?1:0);
})();
