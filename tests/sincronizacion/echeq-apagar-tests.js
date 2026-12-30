// eCheq desde Cargar gasto, Pagar al proveedor y la hoja del viernes (fecha
// de entrega, fecha de débito, monto y banco Galicia / BBVA Francés);
// A pagar en una sola tabla con lo último cargado arriba, orden por columna y
// la columna "Cargado" oculta por defecto; Pagos del viernes sin las OC
// opcionales y con un calendario que pinta los días con pagos.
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
  await p.waitForTimeout(300);
  return p;
}
const esperarGuardado=async p=>{ await p.waitForTimeout(1200); await p.waitForFunction(()=>!hayGuardadoPendiente,null,{timeout:15000}); await p.waitForTimeout(200); };
(async()=>{
  const b=await chromium.launch();
  await withServer(async()=>{
    const A=await tab(b);
    const hoy=await A.evaluate(()=>today());
    const caja0=await A.evaluate(()=>state.caja);
    const mas30=await A.evaluate(h=>addDays(h,30),hoy);

    console.log('E1 — eCheq desde Cargar gasto');
    await A.evaluate(()=>{ openModalCompra('ob1'); document.getElementById('f-concepto').value='Chapas eCheq'; document.getElementById('f-unitario').value=100000; previewCompraMonto(); });
    const ops=await A.$$eval('#f-salida option',o=>o.map(x=>x.textContent));
    ok(ops.includes('eCheq Galicia (diferido)') && ops.includes('eCheq BBVA (Francés) (diferido)'), '"Sale de" ofrece eCheq Galicia y eCheq BBVA (Francés)');
    await A.selectOption('#f-salida','eCheq BBVA');
    let v=await A.evaluate(()=>({sf:document.getElementById('wrap-sinfecha').classList.contains('hidden'), fecha:!document.getElementById('wrap-fecha').classList.contains('hidden'), deb:!document.getElementById('wrap-debito').classList.contains('hidden'), monto:!document.getElementById('wrap-echeq-monto').classList.contains('hidden'), lbl:document.getElementById('lbl-fecha-pago').textContent, ent:document.getElementById('f-fechapago').value, debv:document.getElementById('f-debito').value}));
    ok(v.sf && v.fecha && v.deb && v.monto && /entrega/.test(v.lbl), 'pide fecha de entrega, fecha de débito y monto');
    ok(v.ent===hoy && v.debv===mas30, 'entrega hoy y débito a 30 días por defecto');
    await A.evaluate(()=>submitCompra());
    let r=await A.evaluate(()=>{ const p=state.pagos.find(p=>p.concepto==='Chapas eCheq'); return {p, saldo:pagoSaldoAPagar(p), caja:state.caja}; });
    const e=r.p.pagosRealizados[0];
    ok(e && e.echeq && e.emitido===hoy && e.fecha===mas30 && cerca(e.monto,100000) && e.formaPago==='eCheq BBVA' && e.aplicado===false, 'queda el eCheq por todo el gasto (100.000), entregado hoy, se debita en 30 días');
    ok(r.saldo===0 && cerca(r.caja,caja0), 'la factura queda cubierta y no sale plata todavía');
    await A.evaluate(()=>{ showView('pagos'); setPagosFilter('apagar'); });
    ok(!/Chapas eCheq/.test(await A.textContent('#pagos-apagar')), 'no figura en A pagar');
    // monto parcial
    await A.evaluate(()=>{ openModalCompra('ob1'); document.getElementById('f-concepto').value='Parcial eCheq'; document.getElementById('f-unitario').value=10000; document.getElementById('f-salida').value='eCheq Galicia'; onMedioPagoChange(); document.getElementById('f-echeq-monto').value=4000; submitCompra(); });
    r=await A.evaluate(()=>{ const p=state.pagos.find(p=>p.concepto==='Parcial eCheq'); return {saldo:pagoSaldoAPagar(p), fp:p.fechaPago}; });
    ok(cerca(r.saldo,6000) && /Parcial eCheq/.test(await A.textContent('#pagos-apagar')), 'con un eCheq parcial (4.000 de 10.000) el resto queda en A pagar');
    // editar otro dato no duplica el eCheq
    const idCh=await A.evaluate(()=>state.pagos.find(p=>p.concepto==='Chapas eCheq').id);
    await A.evaluate(id=>{ openModalCompra(null,id); }, idCh);
    v=await A.evaluate(()=>({deb:document.getElementById('f-debito').value, dis:document.getElementById('f-echeq-monto').disabled}));
    ok(v.deb===mas30 && v.dis, 'al editarlo muestra su débito y el monto del eCheq ya entregado');
    await A.evaluate(id=>{ document.getElementById('f-concepto').value='Chapas eCheq editado'; submitCompra(id); }, idCh);
    r=await A.evaluate(id=>state.pagos.find(p=>p.id===id).pagosRealizados.length, idCh);
    ok(r===1, 'editar otro dato no duplica el eCheq');

    console.log('E2 — Pagos del viernes: entrega y débito');
    let html=await A.evaluate(h=>{ setPagosFilter('viernes'); pvSetFecha(h); return document.getElementById('pv-hoja').textContent; }, hoy);
    ok(/eCheq entregados hoy/.test(html) && /Chapas eCheq/.test(html), 'el día de entrega figura en "eCheq entregados"');
    html=await A.evaluate(d=>{ pvSetFecha(d); return document.getElementById('pv-hoja').textContent; }, mas30);
    ok(/Débito de eCheq/.test(html) && /100\.000,00/.test(html), 'el día del débito figura en los pagos del día');

    console.log('E3 — eCheq desde la hoja del viernes');
    await A.evaluate(h=>{ state.pagos.push({id:'pvx',tipo:'variable',categoria:'otros',concepto:'Pendiente viernes',cantidad:1,unitario:5000,ivaAplica:false,monto:5000,proveedorId:null,fechaFactura:h,formaPago:'Transferencia Galicia',fechaPago:h,pagosRealizados:[]}); pvSetFecha(h); renderAll(); }, hoy);
    const opsV=await A.$$eval('#pv-hoja tr:has-text("Pendiente viernes") select option',o=>o.map(x=>x.textContent));
    ok(opsV.some(t=>/eCheq BBVA \(Francés\)/.test(t)) && opsV.some(t=>/eCheq Galicia/.test(t)), 'el selector "Sale de" de la hoja ofrece eCheq');
    await A.selectOption('#pv-hoja tr:has-text("Pendiente viernes") select','echeq-galicia');
    ok(/Pagar con eCheq Galicia/.test(await A.textContent('#modal-content h3')), 'abre el formulario del eCheq');
    v=await A.evaluate(()=>({m:+document.getElementById('f-monto').value, ent:document.getElementById('f-fecha').value, deb:document.getElementById('f-debito').value}));
    ok(v.m===5000 && v.ent===hoy && v.deb===mas30, 'monto = saldo, entrega = fecha de la hoja, débito a 30 días');
    await A.evaluate(()=>modalEl.querySelector('.modal-actions .btn-primary').click());
    r=await A.evaluate(()=>{ const p=state.pagos.find(p=>p.id==='pvx'); return {e:p.pagosRealizados[0], saldo:pagoSaldoAPagar(p), caja:state.caja}; });
    ok(r.e && r.e.echeq && r.e.formaPago==='eCheq Galicia' && r.saldo===0 && cerca(r.caja,caja0), 'queda el eCheq, la factura cubierta, sin mover caja');
    html=await A.textContent('#pv-hoja');
    ok(/eCheq entregados hoy[\s\S]*Pendiente viernes/.test(html), 'pasa a "eCheq entregados hoy"');

    console.log('E4 — eCheq desde Pagar al proveedor');
    await A.evaluate(()=>{ state.proveedores.push({id:'prE',nombre:'Prov eCheq',cuit:''}); ['2026-11-01','2026-11-20'].forEach((f,i)=>state.pagos.push({id:'pe'+i,tipo:'variable',categoria:'otros',concepto:'Fact '+i,cantidad:1,unitario:3000,ivaAplica:false,monto:3000,proveedorId:'prE',fechaFactura:f,formaPago:'A definir',fechaPago:f,pagosRealizados:[]})); state.selectedProveedorId='prE'; renderAll(); openModalPagoProveedor(); });
    ok(await A.$$eval('#f-salida option',o=>o.some(x=>/eCheq Galicia/.test(x.textContent))), 'ofrece eCheq');
    await A.evaluate(()=>{ document.getElementById('f-monto').value=4000; document.getElementById('f-salida').value='eCheq Galicia'; onMedioPagoChange(); submitPagoProveedor('prE'); });
    r=await A.evaluate(()=>['pe0','pe1'].map(id=>{ const p=state.pagos.find(x=>x.id===id); return [pagoSaldoAPagar(p), (p.pagosRealizados[0]||{}).echeq]; }));
    ok(r[0][0]===0 && r[0][1] && cerca(r[1][0],2000) && r[1][1], 'cubre la factura más vieja y parte de la siguiente');
    ok(cerca(await A.evaluate(()=>state.caja),caja0), 'sin mover caja');

    console.log('E5 — Débito al llegar la fecha');
    await A.evaluate(h=>{ const p=state.pagos.find(p=>p.id==='pvx'); p.pagosRealizados[0].fecha=h; reconciliarPagosProgramados(); renderAll(); }, hoy);
    ok(cerca(await A.evaluate(()=>state.caja),caja0-5000), 'el día del débito sale la plata');

    console.log('E6 — Calendario de Pagos del viernes');
    await A.evaluate(()=>{ state.pagos.push({id:'pasado',tipo:'variable',categoria:'otros',concepto:'Pagado un jueves',cantidad:1,unitario:100,ivaAplica:false,monto:100,fechaFactura:'2026-11-12',formaPago:'Efectivo',fechaPago:'2026-11-12',pagosRealizados:[{fecha:'2026-11-12',monto:100,formaPago:'Efectivo',aplicado:true}]}); renderAll(); });
    ok(await A.$$eval('#pv-fecha-btn',e=>e.length)===1 && !(await A.$$eval('input#pv-fecha[type=date]',e=>e.length)), 'la fecha se elige con un calendario propio');
    await A.click('#pv-fecha-btn');
    ok(await A.isVisible('#pv-cal'), 'se abre al tocar la fecha');
    for(let i=0;i<12 && !(await A.evaluate(()=>pvCalMes))?.startsWith('2026-11');i++) await A.click('#pv-cal .pv-cal-head button:first-child');
    v=await A.evaluate(()=>{ const bs=[...document.querySelectorAll('#pv-cal .pv-cal-grid button')]; const c=d=>bs.find(x=>x.textContent===String(d)).className; return {d12:c(12), d01:c(1), d20:c(20), d13:c(13)}; });
    ok(/hecho/.test(v.d12) && !/pend/.test(v.d12), 'un día con pagos hechos (jueves 12/11) en verde');
    ok(/pend/.test(v.d20) && !/hecho|pend/.test(v.d13) && !/hecho|pend/.test(v.d01), 'días con pagos pendientes en ámbar (20/11), y los días sin pagos —o ya cubiertos con eCheq— sin color');
    await A.click('#pv-cal .pv-cal-grid button:text-is("12")');
    ok(await A.evaluate(()=>pvState.fecha)==='2026-11-12' && /Pagado un jueves/.test(await A.textContent('#pv-hoja')) && !(await A.isVisible('#pv-cal')), 'al tocar el día se abre la hoja de ese día');
    ok(/12 de noviembre de 2026/.test(await A.textContent('#pv-fecha-btn')), 'el botón muestra la fecha elegida');

    console.log('E6b — Factura adjunta en la hoja del viernes');
    await A.evaluate(h=>{ state.pagos.push({id:'fadj',tipo:'fijo',categoria:'sueldos',concepto:'Sueldo con factura',cantidad:1,unitario:700,ivaAplica:false,monto:700,formaPago:'Efectivo',fechaPago:h,facturaUrl:'https://drive.example/f1',pagosRealizados:[]}); state.pagos.push({id:'fnum',tipo:'fijo',categoria:'otros',concepto:'Con numero',cantidad:1,unitario:50,ivaAplica:false,monto:50,numeroFactura:'0001-00000123',formaPago:'Efectivo',fechaPago:h,facturaUrl:'https://drive.example/f2',pagosRealizados:[]}); pvSetFecha(h); renderAll(); }, hoy);
    v=await A.evaluate(()=>{ const f=t=>[...document.querySelectorAll('#pv-hoja tr')].find(r=>r.textContent.includes(t)).children[2]; return {a:f('Sueldo con factura').innerHTML, b:f('Con numero').textContent}; });
    ok(/href="https:\/\/drive.example\/f1"/.test(v.a) && /Factura/.test(v.a), 'un gasto sin número pero con la factura adjunta muestra "📎 Factura" (no "—")');
    ok(/0001-00000123/.test(v.b) && /Factura/.test(v.b), 'con número: muestra el número y el link');
    const pdfH=await A.evaluate(()=>pvHojaHtml(false));
    ok(/Factura adjunta/.test(pdfH) && !/drive\.example/.test(pdfH), 'en el PDF dice "Factura adjunta"');
    await A.evaluate(()=>{ state.pagos=state.pagos.filter(p=>p.id!=='fadj'&&p.id!=='fnum'); renderAll(); });

    console.log('E7 — A pagar: orden');
    await A.evaluate(()=>{ ['Primero','Segundo','Tercero'].forEach((c,i)=>{ openModalCompra(null,null,'variable'); document.getElementById('f-concepto').value=c; document.getElementById('f-unitario').value=[300,100,200][i]; submitCompra(); }); setPagosFilter('apagar'); });
    let filas=await A.$$eval('#pagos-apagar tbody tr .sub',e=>e.map(x=>x.textContent));
    ok(filas.slice(0,3).join()==='Tercero,Segundo,Primero', 'lo último cargado arriba ('+filas.slice(0,3).join(', ')+')');
    let ths=await A.$$eval('#pagos-apagar thead th',e=>e.map(x=>x.textContent));
    ok(!ths.includes('Cargado'), 'la columna "Cargado" está oculta por defecto');
    await A.check('#apagar-ver-cargado');
    ths=await A.$$eval('#pagos-apagar thead th',e=>e.map(x=>x.textContent));
    const celda=await A.$eval('#pagos-apagar tbody tr td',td=>td.textContent);
    ok(ths[0]==='Cargado' && celda===(hoy.slice(8)+'/'+hoy.slice(5,7)+'/'+hoy.slice(0,4)), 'con el tilde aparece "Cargado" con la fecha de carga ('+celda+')');
    await A.click('#pagos-apagar th:text-is("Saldo")');
    let saldos=await A.$$eval('#pagos-apagar tbody tr td.num',e=>e.map(x=>+x.textContent.replace(/[^\d,]/g,'').replace(',','.')));
    ok(saldos.every((x,i)=>i===0||saldos[i-1]>=x) && await A.$eval('#pagos-apagar th:text-is("Saldo")',t=>t.dataset.orden)==='desc', 'tocando "Saldo" ordena de mayor a menor (▼)');
    await A.click('#pagos-apagar th:text-is("Saldo")');
    saldos=await A.$$eval('#pagos-apagar tbody tr td.num',e=>e.map(x=>+x.textContent.replace(/[^\d,]/g,'').replace(',','.')));
    ok(saldos.every((x,i)=>i===0||saldos[i-1]<=x), 'otra vez: de menor a mayor (▲)');
    await A.click('#pagos-apagar th:text-is("Proveedor / concepto")');
    ok(await A.$eval('#pagos-apagar th:text-is("Proveedor / concepto")',t=>t.dataset.orden)==='asc', 'se puede ordenar por cualquier columna');
    await esperarGuardado(A);
    await A.reload(); await A.waitForFunction(()=>typeof bootCompleto!=='undefined'&&bootCompleto);
    await A.evaluate(()=>{ showView('pagos'); setPagosFilter('apagar'); });
    ok(await A.$eval('#pagos-apagar th:text-is("Proveedor / concepto")',t=>t.dataset.orden)==='asc' && (await A.$$eval('#pagos-apagar thead th',e=>e.map(x=>x.textContent)))[0]==='Cargado', 'recuerda el orden y la columna "Cargado" al volver a abrir');
    await A.click('text=Volver a lo último cargado arriba');
    filas=await A.$$eval('#pagos-apagar tbody tr .sub',e=>e.map(x=>x.textContent));
    ok(filas[0]==='Tercero', '"Volver a lo último cargado arriba"');

    console.log('E8 — Guardado, otra pestaña y celular');
    await esperarGuardado(A);
    const s=await dump();
    ok(s.pagos.some(p=>(p.pagosRealizados||[]).some(x=>x.echeq && x.formaPago==='eCheq BBVA' && x.emitido===hoy)), 'el eCheq queda guardado en la planilla');
    const B=await tab(b);
    ok(await B.evaluate(()=>{ const p=state.pagos.find(p=>p.concepto==='Chapas eCheq editado'); return p && pagoSaldoAPagar(p)===0; }), 'otra pestaña lo ve cubierto');
    const M=await tab(b,390);
    let w=await M.evaluate(()=>{ showView('pagos'); setPagosFilter('apagar'); return document.documentElement.scrollWidth; });
    ok(w<=390, 'A pagar a 390px sin desborde');
    await M.evaluate(()=>setPagosFilter('viernes')); await M.click('#pv-fecha-btn');
    w=await M.evaluate(()=>({doc:document.documentElement.scrollWidth, cal:document.getElementById('pv-cal').getBoundingClientRect().right}));
    ok(w.doc<=390 && w.cal<=390, 'calendario a 390px sin desborde');
  });
  await b.close();
  console.log(fails? `\n${fails} FALLA(S)` : '\nTODO OK');
  process.exit(fails?1:0);
})();
