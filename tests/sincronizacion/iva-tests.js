// Pruebas del estado de resultados sin IVA de la obra, el cuadro de IVA,
// las retenciones de los cobros y las percepciones de los gastos — con los
// números reales de la obra X-790. Mismo esquema que funciones-tests.js
// (app real en Chromium contra el backend-AppsScript.gs real sobre un Sheet
// simulado). Ver README.md para preparar nuevo.html.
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
async function tab(b){
  const p=await b.newPage({viewport:{width:1366,height:900}}); p.on('dialog',d=>d.accept()); p.on('pageerror',e=>{console.log('   PAGEERROR',e.message); fails++;});
  await p.goto('file://'+__dirname+'/nuevo.html');
  await p.waitForFunction(()=>typeof bootCompleto!=='undefined'&&bootCompleto);
  await p.waitForTimeout(300);
  await p.evaluate(()=>{ window.open=()=>({document:{write(h){ window.__impreso=h; }, close(){}}}); });
  return p;
}
const esperarGuardado=async p=>{ await p.waitForTimeout(1200); await p.waitForFunction(()=>!hayGuardadoPendiente,null,{timeout:15000}); await p.waitForTimeout(200); };
(async()=>{
  const b=await chromium.launch();
  console.log('I1 — X-790: estado de resultados sin IVA, retenciones, impuestos editables, cuadro de IVA');
  await withServer(async()=>{
    const A=await tab(b);
    await A.evaluate(()=>{
      state.obras.push({id:'x790', code:'X-790', cliente:'GALILEO', encargado:'—', fechaInicio:'2026-10-28', estado:'finalizada',
        presupuesto:{materiaPrima:10000000,manoObra:0,logistica:0,estadia:0},
        presupuestoDetalle:{mpItems:[{detalle:'Materiales',cantidad:1,unitario:10000000}],logItems:[],estItems:[],moRoles:[],dias:0,cotizacion:1511.5,cargasSociales:0,factor:0.1162,iibbPct:0.05,debCredPct:0.6,ivaPct:21,descuentoPct:0,vendedorModo:'pct',vendedorPct:0,vendedorMonto:0,socio1Nombre:'LF',socio1Pct:33.33,socio2Nombre:'LP',socio2Pct:33.33},
        presupuestoResumen:{costos:10000000,beneficio:1162000,impuestos:639136.12,subtotalPresupuesto:11801136.12,descuento:0,subtotalPrevioComisiones:11801136.12,comisionVendedor:0,presupuestoSinIva:11801136.12,iva:2478238.5852,totalConIva:14279374.7052,gananciaNeta:1162000,socio1Monto:387294.6,socio2Monto:387294.6,aqMonto:387410.8},
        real:{materiaPrima:0,manoObra:0,logistica:0,estadia:0,otros:0}, ingresos:{facturado:14279374.7052, cobrado:13798271.89},
        ingresosList:[{id:'ing790', fecha:'2026-09-07', monto:13798271.89, medioPago:'Cheque', numeroFactura:'387', numeroCobranza:'381'}],
        facturasVenta:[], documentos:[], sinCobrosPendientes:false, jornalesConfig:{asignados:[],horasExtra:{},viaje:{},bonos:[],horas:[]}, comisionOverride:null});
      const pg=(id,cat,concepto,iva,monto,forma)=>({id,tipo:'obra',obraId:'x790',categoria:cat,concepto,cantidad:1,unitario:monto,ivaAplica:iva,monto,proveedorId:null,numeroFactura:null,fechaFactura:'2026-09-19',formaPago:forma,fechaPago:'2026-09-19',numeroOC:null,origenFondo:null,pagosRealizados:[{fecha:'2026-09-19',monto,fondo:null,formaPago:forma,aplicado:true}]});
      state.pagos.push(pg('p563','materiaPrima','OC 563',true,2866973.2014,'eCheq'), pg('pmat','materiaPrima','Materiales utilizados',false,3230000,'Transferencia'),
        pg('pcomb','combustible','Ida y vuelta',false,50000,'Transferencia'), pg('ptel','telepase','Ida y vuelta',false,40000,'Transferencia'));
      recomputeObraReal(getObra('x790')); renderAll(); goToObra('x790');
    });
    // Retenciones del cobro desde el formulario
    await A.evaluate(()=>openModalIngreso('x790','ing790'));
    await A.fill('#f-ret-iibb','300000'); await A.fill('#f-ret-iva','150000'); await A.fill('#f-ret-ganancias','31102.82');
    ok(/14\.279\.374,71/.test(await A.textContent('#f-cobro-total')), 'el formulario muestra el total de la factura cancelado');
    await A.click('#modal-content .modal-actions button.btn-primary');
    // IIBB al 3% y comisión de 1.000.000
    await A.evaluate(()=>openModalImpuestoObra('x790','iibb'));
    ok(await A.inputValue('#f-imp-pct')==='5', 'el IIBB arranca con la alícuota del presupuesto (5%)');
    await A.fill('#f-imp-pct','3'); await A.click('#modal-content .modal-actions button.btn-primary');
    await A.evaluate(()=>openModalComisionObra('x790'));
    await A.selectOption('#f-com-modo','monto'); await A.fill('#f-com-monto','1000000'); await A.click('#modal-content .modal-actions button.btn-primary');
    const er=await A.evaluate(()=>{ const e=obraEstadoResultados(getObra('x790')); return {ventas:e.ventas,costos:e.costosTotal,mat:e.costos.materiaPrima,iibb:e.iibb,dc:e.debCred,com:e.comisionVendedor,g:e.gananciaNeta,gA:e.gananciaAntesGanancias,gE:e.gananciasEst,pres:e.pres}; });
    ok(cerca(er.ventas,11801136.12), 'ventas netas sin IVA = 11.801.136,12 ('+er.ventas+')');
    ok(cerca(er.mat,5599399.34) && cerca(er.costos,5689399.34), 'costos sin IVA = 5.689.399,34 (materiales 5.599.399,34)');
    ok(cerca(er.iibb,354034.08), 'IIBB 3% = 354.034,08 ('+er.iibb+')');
    ok(cerca(er.dc,119911.47), 'débitos y créditos 0,6% sobre cobros + pagos bancarios = 119.911,47 ('+er.dc+')');
    ok(cerca(er.com,1000000), 'comisión 1.000.000');
    ok(cerca(er.gA,4637791.23), 'ganancia antes de Ganancias = 4.637.791,23 ('+er.gA+')');
    ok(cerca(er.gE,4637791.23*0.35) && cerca(er.g,4637791.23*0.65), 'Ganancias estimado 35% y ganancia neta a repartir = 65% ('+er.g+')');
    ok(cerca(er.pres.iibb+er.pres.debCred,639136.12) && cerca(er.pres.gananciaAntesGanancias,1162000) && cerca(er.pres.gananciaNeta,1162000*0.65), 'presupuestado: impuestos 639.136,12 y ganancia 1.162.000 antes de Ganancias (cierra con el armador)');
    const c=await A.evaluate(()=>{ const x=obraCuadroIva(getObra('x790')); return {d:x.debito,cr:x.credito,s:x.saldoIva,si:x.saldoIibb,g:x.retGanancias}; });
    ok(cerca(c.d,2478238.59) && cerca(c.cr,497573.86) && cerca(c.s,1830664.73), 'cuadro de IVA: débito 2.478.238,59 − crédito 497.573,86 − retención 150.000 = 1.830.664,72');
    ok(cerca(c.si,54034.08), 'IIBB a pagar: 354.034,08 − 300.000 retenidos = 54.034,08');
    const pl=await A.evaluate(()=>{ const p=obraPlanillaPagos(getObra('x790')); return {iva:p.iva,iibb:p.iibb,dif:p.diferencia,disp:p.disponible}; });
    ok(cerca(pl.iva,1830664.73) && cerca(pl.iibb,54034.08), 'la Planilla de Pagos usa los mismos saldos de IVA e IIBB');
    ok(cerca(pl.dif,0), 'con Ganancias apartado (menos lo retenido), la Diferencia da 0 sin jornales en la obra ('+pl.dif+')');
    await A.evaluate(()=>goToObra('x790'));
    const txt=await A.textContent('#obra-detail-content');
    ok(/estado de resultados/.test(txt) && /Cuadro de IVA/.test(txt) && /4\.637\.791,23/.test(txt) && /1\.830\.664,72/.test(txt), 'la obra muestra el estado de resultados y el cuadro de IVA');
    ok(/14\.279\.374,71/.test(txt), 'la tabla de cobros muestra el total cancelado');
    ok(/Impuesto a las ganancias \(estimado 35%\)/.test(txt) && /ya a cuenta/.test(txt) && /Importe facturado/.test(txt) && /Total de retenciones/.test(txt) && /fondo de emergencia/.test(txt), 'la Planilla muestra importe facturado, retenciones, Ganancias a apartar y fondo de emergencia');
    const pj=await A.evaluate(()=>obraPlanillaPagos(getObra('x790')).paraJornales);
    ok(cerca(pj,0), 'sin jornales, queda $0 para jornales ('+pj+')');
    if(process.env.SHOT_DIR) await A.screenshot({path:process.env.SHOT_DIR+'/shot-x790.png', fullPage:true}).catch(()=>{});
    // Percepciones en un gasto nuevo, desde el formulario
    await A.evaluate(()=>openModalCompra('x790'));
    await A.fill('#f-concepto','Lana con percepciones'); await A.evaluate(()=>{document.getElementById('wrap-mas').open=true;}); await A.fill('#f-cantidad','1'); await A.fill('#f-unitario','1000');
    await A.check('#f-iva'); await A.fill('#f-percep-iva','30'); await A.fill('#f-percep-iibb','20'); await A.fill('#f-percep-gan','15');
    await A.click('#modal-content .modal-actions button.btn-primary');
    const gp=await A.evaluate(()=>{ const p=state.pagos.find(x=>x.concepto==='Lana con percepciones'); return {m:p.monto,iva:pagoIvaMonto(p),pi:p.percepcionIva,pg:p.percepcionGanancias,pgo:obraCuadroIva(getObra('x790')).percGanancias}; });
    ok(cerca(gp.m,1275) && cerca(gp.iva,210) && gp.pi===30 && gp.pg===15, 'gasto con percepciones: total 1.275, IVA 210, percepción de IVA 30 y de Ganancias 15');
    ok(cerca(gp.pgo,15), 'el cuadro de IVA de la obra muestra la percepción de Ganancias');
    const er2=await A.evaluate(()=>obraEstadoResultados(getObra('x790')).costos.materiaPrima);
    ok(cerca(er2,5600399.34), 'al costo sin IVA solo suma el neto (1.000)');
    await esperarGuardado(A);
    const s=await dump();
    const o=s.obras.find(x=>x.id==='x790');
    ok(o.impuestosReal && o.impuestosReal.iibb.valor===3, 'el IIBB editado quedó guardado en la planilla');
    ok(o.ingresosList[0].retenciones && o.ingresosList[0].retenciones.iva===150000, 'las retenciones del cobro quedaron guardadas');
    const pgs=s.pagos.find(x=>x.concepto==='Lana con percepciones');
    ok(pgs && pgs.percepcionIva===30 && pgs.percepcionIibb===20 && pgs.percepcionGanancias===15, 'las percepciones del gasto (IVA, IIBB y Ganancias) quedaron guardadas');
    const B=await tab(b);
    ok(await B.evaluate(()=>Math.abs(obraEstadoResultados(getObra('x790')).gananciaAntesGanancias-(4637791.23-1000))<0.02), 'otra pestaña recién abierta calcula lo mismo');
    // Presupuesto: al reabrirlo conserva el 5% con el que se guardó
    await B.evaluate(()=>openPresupuestoBuilder('x790'));
    ok(await B.evaluate(()=>document.getElementById('pb-provincia').value)==='0.05', 'al reabrir el presupuesto conserva el 5% guardado');
    await B.evaluate(()=>openPresupuestoBuilder());
    ok(await B.evaluate(()=>document.getElementById('pb-provincia').value)==='0.03', 'un presupuesto nuevo arranca con Buenos Aires 3%');
    await A.close(); await B.close();
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK');
  process.exit(fails?1:0);
})();
