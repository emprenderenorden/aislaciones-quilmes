// Pruebas de "Importar pagos" (planilla de Xubio + columna IVA): búsqueda del
// gasto por factura o por proveedor/concepto e importe, cuenta → "Sale de",
// vista previa con errores y avisos, registro (caja / FIMA), saldo a favor
// por pagar de más y su uso al pagar otra factura, planilla ya subida,
// plantilla vacía y Resultados. Mismo esquema que las demás suites (app real
// contra el backend real simulado). Necesita SheetJS instalado global:
// `npm i -g xlsx@0.18.5` (la app lo carga de cdnjs; acá se sirve local).
const raizGlobal = require('child_process').execSync('npm root -g').toString().trim();
const { chromium } = require(raizGlobal+'/playwright');
const XLSX = require(raizGlobal+'/xlsx');
const fs = require('fs'), os = require('os'), path = require('path');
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
  const p=await b.newPage({viewport:{width:ancho||1366,height:900}, acceptDownloads:true}); p.on('dialog',d=>d.accept()); p.on('pageerror',e=>{console.log('   PAGEERROR',e.message); fails++;});
  await p.route('**/xlsx.full.min.js', r=>r.fulfill({path: raizGlobal+'/xlsx/dist/xlsx.full.min.js', contentType:'application/javascript'}));
  await p.goto('file://'+__dirname+'/nuevo.html');
  await p.waitForFunction(()=>typeof bootCompleto!=='undefined'&&bootCompleto);
  await p.waitForTimeout(300);
  return p;
}
const esperarGuardado=async p=>{ await p.waitForTimeout(1200); await p.waitForFunction(()=>!hayGuardadoPendiente,null,{timeout:15000}); await p.waitForTimeout(200); };
const TIT = ['Fecha *','Nombre del proveedor *','Número de pago *','Cuenta contable *','Importe *','Retención','Número de comprobante','Importe ISAR','Importe retenido','Observaciones','Aplicación/Nro de factura','IVA'];
function planilla(filas){
  const ws = XLSX.utils.aoa_to_sheet([TIT, ...filas]); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pagos');
  const f = path.join(os.tmpdir(), 'pagos-'+Date.now()+Math.random().toString(36).slice(2,6)+'.xlsx'); XLSX.writeFile(wb, f); return f;
}
const filasPreview = (A)=> A.evaluate(()=>[...document.querySelectorAll('#imp-body tr')].map(tr=>({clase:tr.className, txt:tr.textContent})));
(async()=>{
  const b=await chromium.launch();
  console.log('I1 — Importar pagos');
  await withServer(async()=>{
    const A=await tab(b);
    const hoy = await A.evaluate(()=>today());
    const [y,m,d] = hoy.split('-'); const hoyAr = `${d}/${m}/${y}`;
    await A.evaluate(()=>{
      state.proveedores.push({id:'prA',nombre:'Edenor'},{id:'prB',nombre:'Corralón Quilmes S.A.'},{id:'prC',nombre:'Fletes Ruiz'});
      const pg=(id,o)=>({id,tipo:'obra',obraId:'ob1',categoria:'materiaPrima',concepto:'Gasto '+id,cantidad:1,unitario:o.monto,ivaAplica:false,proveedorId:null,numeroFactura:null,fechaFactura:'2026-11-01',formaPago:'A definir',fechaPago:null,numeroOC:null,origenFondo:null,pagosRealizados:[],...o});
      state.pagos.push(
        pg('F1',{proveedorId:'prB',numeroFactura:'0003-00012345',monto:1210,unitario:1000,ivaAplica:true}),
        pg('F2',{tipo:'fijo',obraId:null,categoria:'alquiler',concepto:'Alquiler galpón',monto:500}),
        pg('F3',{tipo:'fijo',obraId:null,categoria:'servicios',proveedorId:'prA',numeroFactura:'0001-00000777',monto:300}),
        pg('F4a',{proveedorId:'prC',categoria:'logistica',monto:200}),
        pg('F4b',{proveedorId:'prC',categoria:'logistica',monto:250}),
        pg('F5',{proveedorId:'prB',numeroFactura:'0003-00099999',monto:400}),
      );
      state.caja = 10000; window.__obras0 = null; state.movimientosFima.push({id:'fmIni',fecha:'2026-11-01',fondo:'obras',obraId:null,concepto:'Aporte',tipo:'in',monto:5000}); recomputeFondos();
      renderAll(); showView('pagos');
    });
    await esperarGuardado(A);
    ok(await A.isVisible('button:has-text("Plantilla de pagos")') && await A.isVisible('button:has-text("Importar pagos")'), 'botones Plantilla de pagos e Importar pagos en Pagos');

    // Plantilla vacía
    const [dl] = await Promise.all([A.waitForEvent('download'), A.click('button:has-text("Plantilla de pagos")')]);
    const fp = await dl.path(); const wbP = XLSX.readFile(fp); const tP = XLSX.utils.sheet_to_json(wbP.Sheets['Pagos'],{header:1});
    ok(dl.suggestedFilename()==='plantilla-pagos.xlsx' && wbP.SheetNames.join()==='Pagos' && JSON.stringify(tP[0])===JSON.stringify(TIT) && tP.length===1, 'la plantilla sale vacía, hoja Pagos, columnas de Xubio con "Aplicación/Nro de factura" e IVA');

    const arch = planilla([
      [hoyAr,'Corralón Quilmes','X-0001-00000001','Banco Galicia Cta. Cte.',1410,'Locación de Obras y/o Servicios','0001-00000001',12830,25.5,'Pago factura','A-00003-00012345','Más IVA'],
      [hoyAr,'Alquiler','','Caja',500,'','','','','','','Sin IVA'],
      [hoyAr,'Edenor','X-0001-00000002','FIMA Obras','300,00','','','','','','1-777','Más IVA'],
      [hoyAr,'Fletes Ruiz','','Mercado Pago',250,'','','','','','','Sin IVA'],
      ['32/13/2026','Fletes Ruiz','','Caja',200,'','','','','','','Sin IVA'],
      [hoyAr,'Fletes Ruiz','','Caja',99,'','','','','','','Sin IVA'],
    ]);
    await A.evaluate(()=>{ window.__obras0 = state.fondos.obras; });
    await A.setInputFiles('#imp-pagos-input', arch);
    await A.waitForSelector('#imp-body tr');
    let fl = await filasPreview(A);
    ok(fl.length===6, 'vista previa con las 6 filas');
    const st = await A.evaluate(()=>impState.filas.map(f=>({pago:f.pagoId, salida:f.salida, motivo:f.motivo})));
    ok(st[0].pago==='F1' && /factura/i.test(st[0].motivo) && st[0].salida==='Transferencia Galicia', 'fila 1: factura A-00003-00012345 encuentra 0003-00012345 y Galicia Cta. Cte. → Banco Galicia');
    ok(st[1].pago==='F2' && st[1].salida==='Efectivo', 'fila 2 sin factura: "Alquiler" encuentra el costo fijo por concepto; Caja → Efectivo');
    ok(st[2].pago==='F3' && st[2].salida==='FIMA|obras', 'fila 3: factura 1-777 y FIMA Obras');
    ok(st[3].pago==='F4b' && st[3].salida==='', 'fila 4: de dos gastos de Fletes Ruiz toma el del mismo importe; Mercado Pago no se reconoce');
    ok(st[5].pago==='' && /elegí/i.test(st[5].motivo), 'fila 6: importe que no coincide con ningún gasto de Fletes Ruiz → hay que elegirlo');
    ok(/imp-aviso/.test(fl[0].clase) && /saldo a favor de Corralón/.test(fl[0].txt) && /200,00/.test(fl[0].txt), 'fila 1 paga 200 de más: aviso de saldo a favor (no error)');
    ok(/imp-error/.test(fl[3].clase) && /Mercado Pago/.test(fl[3].txt), 'fila 4 en rojo por la cuenta');
    ok(/imp-error/.test(fl[4].clase) && /Fecha no válida/.test(fl[4].txt), 'fila 5 en rojo por la fecha');
    ok(await A.evaluate(()=>document.getElementById('imp-registrar').disabled) && /Corregí o destildá 3/.test(await A.textContent('#imp-registrar')), 'no deja registrar con filas en rojo');
    // Corregir: cuenta de la fila 4, destildar 5, elegir gasto de la 6 y destildarla
    await A.selectOption('#imp-body tr:nth-child(4) select', 'Efectivo');
    await A.click('#imp-body tr:nth-child(5) input[type=checkbox]');
    await A.click('#imp-body tr:nth-child(6) input[type=checkbox]');
    fl = await filasPreview(A);
    ok(/imp-ok/.test(fl[3].clase) && /imp-omitida/.test(fl[4].clase), 'corregida la cuenta la fila 4 queda bien; destildadas, la 5 y la 6 no cuentan');
    ok(/Registrar 4 pagos/.test(await A.textContent('#imp-registrar')), 'botón "Registrar 4 pagos"');
    // Elegir a mano en un combo (fila 6 → F4a) y volver a destildar
    await A.click('#imp-body tr:nth-child(6) input[type=checkbox]');
    await A.fill('#imp-g-5-q', 'Gasto F4a'); await A.waitForTimeout(150); await A.keyboard.press('Enter'); await A.waitForTimeout(150);
    ok(await A.evaluate(()=>impState.filas[5].pagoId)==='F4a', 'el gasto se puede elegir a mano tipeando');
    await A.click('#imp-body tr:nth-child(6) input[type=checkbox]');
    await A.click('#imp-registrar');
    await A.waitForTimeout(300);
    const r = await A.evaluate(()=>{ const g=id=>state.pagos.find(p=>p.id===id); return {
      e:['F1','F2','F3','F4a','F4b','F5'].map(id=>pagoEstado(g(id))), f1:g('F1').pagosRealizados, caja:state.caja, obras:state.fondos.obras - window.__obras0,
      favor:saldoAFavorProveedor('prB'), modal:overlay.classList.contains('open') }; });
    ok(JSON.stringify(r.e)===JSON.stringify(['pagado','pagado','pagado','sin_fecha','pagado','sin_fecha']), 'quedan pagados F1, F2, F3 y F4b; F4a y F5 sin tocar ('+r.e.join(',')+')');
    ok(r.f1.length===2 && cerca(r.f1[0].monto,1210) && !r.f1[0].aFavor && cerca(r.f1[1].monto,200) && r.f1[1].aFavor===true, 'F1: 1.210 cancela la factura y 200 quedan marcados como saldo a favor');
    ok(r.f1[0].numeroPago==='X-0001-00000001' && /Locación/.test(r.f1[0].nota) && /25,50/.test(r.f1[0].nota) && /Pago factura/.test(r.f1[0].nota), 'guarda número de pago, observaciones y la retención como nota');
    ok(cerca(r.caja, 10000-1410-500-250), 'caja: −1.410 (Galicia) −500 −250 (efectivo) = '+r.caja);
    ok(cerca(r.obras, -300), 'FIMA Obras −300');
    ok(cerca(r.favor,200), 'saldo a favor de Corralón Quilmes: 200');
    await A.evaluate(()=>{ setPagosFilter('proveedores'); });
    ok(/Saldo a favor: \$ 200,00/.test(await A.textContent('#proveedores-body')), 'la lista de proveedores muestra el saldo a favor');
    await A.evaluate(()=>openProveedorDetalle('prB'));
    ok(/Saldo a favor: \$ 200,00/.test(await A.textContent('#pagos-table-proveedor-detalle')), 'el detalle del proveedor también');
    const mes = hoy.slice(0,7);
    const res = await A.evaluate((mes)=>{ const x=estadoResultadosMes(mes); return {mat:x.costos.materiaPrima, log:x.costos.logistica, salObra:x.salidas.obra, fijos:x.fijos, egr:computeMesResultado(mes).totalEgresos}; }, mes);
    ok(cerca(res.mat, 1000) && cerca(res.log, 250) && cerca(res.salObra, 1410+250), 'Resultados: el excedente sale en el flujo (1.660) pero no es costo (materiales 1.000 sin IVA, logística 250)');
    ok(cerca(res.egr, 1410+500+300+250), 'egresos del mes = lo que salió de verdad (2.460)');
    await esperarGuardado(A);
    let D = await dump();
    const f1s = D.pagos.find(p=>p.id==='F1');
    ok(f1s && f1s.pagosRealizados.some(x=>x.aFavor===true && cerca(x.monto,200)) && cerca(D.caja, r.caja), 'queda guardado en la planilla (con la marca de saldo a favor)');

    // Volver a subir la misma planilla
    await A.evaluate(()=>showView('pagos'));
    await A.setInputFiles('#imp-pagos-input', arch);
    await A.waitForSelector('#imp-body tr');
    const dup = await A.evaluate(()=>impState.filas.map(f=>f.duplicado+'/'+f.incluir));
    ok(dup[0]==='true/false' && dup[1]==='true/false' && dup[2]==='true/false', 'la planilla ya subida: avisa y vienen destildadas ('+dup.slice(0,3).join(',')+')');
    await A.evaluate(()=>closeModal());

    // Usar el saldo a favor: Pagar F5 eligiendo "Saldo a favor"
    const cajaAntes = await A.evaluate(()=>state.caja);
    await A.evaluate(()=>openModalFinalizarPago('F5'));
    ok(await A.evaluate(()=>[...document.querySelectorAll('#f-salida option')].some(o=>o.value==='Saldo a favor' && /200,00/.test(o.textContent))), 'en "Pagar" aparece "Saldo a favor del proveedor ($ 200,00)"');
    await A.fill('#f-monto','300'); await A.selectOption('#f-salida','Saldo a favor');
    let alerta=''; A.once('dialog', d=>{}); 
    await A.evaluate(()=>{ window.__alert=window.alert; window.alert=m=>{window.__ult=m;}; });
    await A.click('#modal-content button.btn-primary');
    ok(/saldo a favor del proveedor es \$ 200,00/.test(await A.evaluate(()=>window.__ult||'')), 'no deja usar más saldo a favor del que hay');
    await A.fill('#f-monto','200'); await A.click('#modal-content button.btn-primary');
    const u = await A.evaluate(()=>{ const p=state.pagos.find(p=>p.id==='F5'); return {e:pagoEstado(p), s:pagoSaldo(p), caja:state.caja, favor:saldoAFavorProveedor('prB')}; });
    ok(u.e==='parcial' && cerca(u.s,200) && cerca(u.caja,cajaAntes) && u.favor===0, 'F5 queda parcial (saldo 200), la caja no se mueve y el saldo a favor queda en 0');
    const res2 = await A.evaluate((mes)=>{ const x=estadoResultadosMes(mes); return {mat:x.costos.materiaPrima, salObra:x.salidas.obra, egr:computeMesResultado(mes).totalEgresos, base:x.baseDebCred}; }, mes);
    ok(cerca(res2.mat, 1000+200) && cerca(res2.salObra, 1660) && cerca(res2.egr, 2460), 'pagar con saldo a favor es costo (+200) pero no plata (flujo igual)');
    await A.evaluate(()=>{ setPagosFilter('viernes'); pvSetFecha(today()); });
    ok(!/Saldo a favor/.test(await A.textContent('#pv-hoja')), 'la hoja de pagos no lo cuenta como salida de una cuenta');

    // Importar pagando con saldo a favor sin saldo → error
    const arch2 = planilla([[hoyAr,'Corralón Quilmes','','Saldo a favor',100,'','','','','','0003-00099999','Sin IVA']]);
    await A.evaluate(()=>showView('pagos'));
    await A.setInputFiles('#imp-pagos-input', arch2);
    await A.waitForSelector('#imp-body tr');
    fl = await filasPreview(A);
    ok(/imp-error/.test(fl[0].clase) && /saldo a favor de Corralón Quilmes S.A. es \$ 0,00/.test(fl[0].txt), 'importar con "Saldo a favor" sin saldo: error');
    await A.evaluate(()=>closeModal());
    // Fecha futura → programado
    const futuro = await A.evaluate(()=>{ const d=new Date(today()+'T12:00'); d.setDate(d.getDate()+10); return d.toISOString().slice(0,10); });
    const arch3 = planilla([[futuro.split('-').reverse().join('/'),'Fletes Ruiz','','BBVA',200,'','','','','','','Sin IVA']]);
    await A.setInputFiles('#imp-pagos-input', arch3);
    await A.waitForSelector('#imp-body tr');
    const c0 = await A.evaluate(()=>state.caja);
    ok(/Fecha futura/.test((await filasPreview(A))[0].txt), 'fecha futura: avisa que queda programado');
    await A.click('#imp-registrar'); await A.waitForTimeout(200);
    const fu = await A.evaluate(()=>{ const p=state.pagos.find(p=>p.id==='F4a'); return {e:pagoEstado(p), caja:state.caja, f:p.formaPago}; });
    ok(fu.e==='programado' && cerca(fu.caja,c0) && fu.f==='Transferencia BBVA', 'queda programado desde Banco BBVA sin descontar todavía');
    await esperarGuardado(A);
    // Otra pestaña
    const B=await tab(b);
    ok(await B.evaluate(()=>saldoAFavorProveedor('prB')===0 && pagoEstado(state.pagos.find(p=>p.id==='F5'))==='parcial' && pagoEstado(state.pagos.find(p=>p.id==='F1'))==='pagado'), 'otra pestaña ve lo mismo después de recargar');
    await B.close();

    // Celular
    const M=await tab(b, 390);
    await M.evaluate(()=>showView('pagos'));
    await M.setInputFiles('#imp-pagos-input', arch);
    await M.waitForSelector('#imp-body tr');
    const w = await M.evaluate(()=>document.documentElement.scrollWidth);
    ok(w<=391, `a 390px la vista previa no desborda la página (${w})`);
    await M.close();
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK');
  process.exit(fails?1:0);
})();
