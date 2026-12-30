// Etapa 1 de la reunión con el dueño: columna de nombres fija en Jornales
// (también en la computadora), recibos sin datos de la empresa para el
// personal por día, descuento claro en el armador de presupuesto, y en la
// Planilla de Pagos: importe facturado (pesos y dólares), retenciones,
// Ganancias estimado a apartar y fondo de emergencia (10% de AQ). Mismo
// esquema que las demás suites (app real contra el backend real simulado).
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
const MES='2026-11';
(async()=>{
  const b=await chromium.launch();
  await withServer(async()=>{
    const A=await tab(b);
    console.log('E1 — Jornales: columna de nombres fija');
    await A.evaluate((MES)=>{
      state.trabajadores.push({id:'t3', nombre:'Ciro', puesto:'Lanero', tipo:'dia', sueldoMensual:0, valorDia:40000, valores:{}});
      state.trabajadores.push({id:'t4', nombre:'Dora', puesto:'Ayudante', tipo:'dia', sueldoMensual:0, valorDia:30000, valores:{}});
      ['03','04','05'].forEach(d=>setDiaEn('t3', MES+'-'+d, {estado:'trabajado', obraId:'ob1'}));
      setDiaEn('t3', MES+'-20', {estado:'trabajado', obraId:'ob1'});
      setDiaEn('t1', MES+'-05', {estado:'trabajado', obraId:'ob1'});
      state.datosEmpresa.nombre='Aislaciones de prueba SA'; state.datosEmpresa.cuit='30-11111111-1';
      renderAll(); showView('jornales'); document.getElementById('jh-mes').value=MES; renderJornalesHistorial();
    }, MES);
    const pos=await A.evaluate(()=>[...document.querySelectorAll('table.tabla-jornales')].map(t=>{ const c=t.querySelector('tbody td, thead th'); return c?getComputedStyle(c).position:'-'; }));
    ok(pos.length>=2 && pos.every(p=>p==='sticky'), 'en la computadora, la primera columna de la grilla y del historial queda fija ('+pos.join(',')+')');

    console.log('E2 — Recibos del personal por día');
    await A.evaluate((MES)=>{ state.pagos.push({id:'adel1', tipo:'fijo', categoria:'sueldo', concepto:'Adelanto Ciro', monto:20000, fecha:MES+'-06', formaPago:'Efectivo', pagosRealizados:[{fecha:MES+'-06', monto:20000, formaPago:'Efectivo'}], trabajadorId:'t3', descuentaPeriodo:MES, descuentaQuincena:1}); renderAll(); }, MES);
    const links=await A.$$eval('#jornales-historial-body tr', trs=>trs.map(t=>t.textContent));
    ok(links.some(t=>/Ciro/.test(t)&&/Recibo/.test(t)) && !links.some(t=>/Ana/.test(t)&&/Recibo/.test(t)), 'el link "Recibo 1ª / 2ª" aparece solo en el personal por día');
    await A.evaluate((MES)=>imprimirRecibosNegro(MES,1), MES);
    let pdf=await A.evaluate(()=>window.__impreso);
    ok((pdf.match(/class="recibo"/g)||[]).length===1 && /Ciro/.test(pdf) && !/Dora/.test(pdf) && !/Ana</.test(pdf), 'los recibos de la quincena: uno por persona, solo por día y con algo para cobrar');
    ok(/Días trabajados \(3 × \$ 40\.000,00\)/.test(pdf) && /− \$ 20\.000,00/.test(pdf) && /Total recibido<\/td><td class="num">\$ 100\.000,00/.test(pdf), 'detalle: 3 días × 40.000 − adelanto 20.000 = 100.000');
    ok(!/Aislaciones de prueba SA|30-11111111-1|Generado por|Desarrollado|<img/.test(pdf), 'sin logo, sin datos de la empresa y sin el pie del sistema');
    ok(/Firma/.test(pdf) && /Aclaración: Ciro/.test(pdf) && /del 1 al 15/.test(pdf), 'con período, firma y aclaración');
    await A.evaluate((MES)=>imprimirRecibosNegro(MES,2,'t3'), MES);
    pdf=await A.evaluate(()=>window.__impreso);
    ok(/2ª quincena/.test(pdf) && /del 16 al 30/.test(pdf) && /\$ 40\.000,00/.test(pdf), 'recibo de una persona en la 2ª quincena (1 día = 40.000)');

    console.log('E3 — Presupuesto: descuento claro');
    await A.evaluate(()=>{ openPresupuestoBuilder(); document.getElementById('pb-cargas-sociales').value=100000; document.getElementById('pb-descuento').value=10; recomputeBuildTotals(); });
    const sum=await A.innerHTML('#pb-summary');
    ok(/desc-line/.test(sum) && /<b>− Descuento \(10% sobre el subtotal sin IVA\)<\/b>/.test(sum) && /Sale de la ganancia/.test(sum), 'el descuento sale en negrita y aclara que sale de la ganancia');
    ok(/Beneficio<\/span>/.test(sum) && /<b>Ganancia neta a repartir<\/b>/.test(sum), 'abajo: beneficio − descuento = ganancia neta a repartir');
    const c=await A.evaluate(()=>buildState.computed);
    ok(cerca(c.descuentoARS, c.subtotalPresupuesto*0.1) && cerca(c.gananciaAntesGanancias, c.beneficioARS+c.impGanancias-c.descuentoARS) && cerca(c.gananciaNeta, c.gananciaAntesGanancias*(1-c.ganPctPres/100)), 'el descuento es el 10% del subtotal y sale de la ganancia (después de Ganancias)');

    console.log('E4 — Planilla de Pagos y estado de resultados de la obra');
    await A.evaluate(()=>{
      const o=getObra('ob1');
      o.presupuestoDetalle={ivaPct:21, iibbPct:0.03, debCredPct:0.6, cotizacion:1000, socio1Nombre:'LF', socio1Pct:15, socio2Nombre:'LP', socio2Pct:15, vendedorModo:'pct', vendedorPct:0};
      o.presupuesto={materiaPrima:200000, manoObra:0, logistica:0, estadia:0};
      o.presupuestoResumen={costos:200000, beneficio:600000, presupuestoSinIva:1000000, totalConIva:1210000, iva:210000, gananciaNeta:600000};
      o.ingresos.facturado=1210000;
      o.ingresosList=[{id:'c1', fecha:'2026-11-10', monto:1190000, formaPago:'Transferencia Galicia', retenciones:{iibb:10000, ganancias:10000}}];
      o.ingresos.cobrado=1190000;
      state.jornales=state.jornales.filter(j=>j.trabajadorId!=='t1' && j.trabajadorId!=='t3');
      renderAll(); goToObra('ob1');
    });
    const er=await A.evaluate(()=>{ const e=obraEstadoResultados(getObra('ob1')); return {gA:e.gananciaAntesGanancias, gE:e.gananciasEst, g:e.gananciaNeta, aq:e.aqMonto, s1:e.socio1Monto, pct:e.gananciasPct, pres:e.pres}; });
    ok(er.gA>0 && cerca(er.gE, er.gA*0.35) && cerca(er.g, er.gA-er.gE) && er.pct===35, 'ganancia antes de Ganancias − Ganancias estimado (35% de Resultados) = ganancia a repartir');
    ok(cerca(er.s1, er.g*0.15) && cerca(er.aq, er.g*0.70), 'el reparto es sobre la ganancia después de Ganancias (AQ 70%)');
    ok(cerca(er.pres.ganancias, 600000*0.35) && cerca(er.pres.gananciaNeta, 600000*0.65), 'presupuestado: 600.000 antes de Ganancias, 390.000 a repartir');
    const p=await A.evaluate(()=>{ const r=obraPlanillaPagos(getObra('ob1')); return {...r, dist:null, cuadro:null}; });
    ok(cerca(p.facturado,1210000) && p.cotizacion===1000, 'importe facturado 1.210.000 con la cotización del presupuesto');
    ok(cerca(p.retenciones.total,20000) && cerca(p.retenciones.iibb,10000) && cerca(p.retenciones.ganancias,10000), 'retenciones de los cobros: IIBB 10.000 + Ganancias 10.000');
    ok(cerca(p.gananciasApartar, er.gE-10000), 'Ganancias a apartar = estimado − 10.000 ya retenidos');
    ok(cerca(p.fondoEmergencia, er.aq*0.10) && cerca(p.aqLibre, er.aq*0.90), 'fondo de emergencia = 10% de la parte de AQ (sale de AQ)');
    const mo=await A.evaluate(()=>obraEstadoResultados(getObra('ob1')).costos.manoObra);
    ok(cerca(p.diferencia, p.disponible-p.totalApartar) && mo>0 && cerca(p.diferencia, mo), 'la diferencia es justo lo de jornales de la obra (horas extra del seed), sin contar nada dos veces ('+p.diferencia+')');
    const card=await A.textContent('#view-obra');
    ok(/Importe facturado \(con IVA\)/.test(card) && /US\$\s?1[.,]210[.,]00/.test(card) && /Total de retenciones/.test(card) && /De AQ: fondo de emergencia \(10%\)/.test(card), 'la card muestra importe en pesos y dólares, retenciones y fondo de emergencia');
    ok(/Ganancia antes de Ganancias/.test(card) && /Impuesto a las ganancias \(estimado 35%\)/.test(card), 'el estado de resultados de la obra muestra el impuesto a las ganancias estimado');
    await A.evaluate(()=>imprimirPlanillaPagos('ob1'));
    pdf=await A.evaluate(()=>window.__impreso);
    ok(/Importe facturado/.test(pdf) && /Total de retenciones/.test(pdf) && /Impuesto a las ganancias \(estimado 35%\)/.test(pdf) && /fondo de emergencia/.test(pdf), 'el PDF de la Planilla también');

    console.log('E5 — Celular');
    await A.setViewportSize({width:390,height:800}); await A.evaluate(()=>showView('jornales')); await A.waitForTimeout(300);
    ok(!(await A.evaluate(()=>document.documentElement.scrollWidth>innerWidth)), 'Jornales a 390px no se desborda');
  });
  await b.close();
  console.log(fails?`\n${fails} FALLAS`:'\nTODO OK');
  process.exit(fails?1:0);
})();
