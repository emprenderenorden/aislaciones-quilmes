// Pruebas de Resultados (mes) y Resumen anual: estado de resultados sin IVA
// (ventas totales − IVA débito = ventas netas …), flujo de fondos, IVA y
// otros impuestos (Ganancias incluido) e indicadores — con un mes armado a
// mano y los números esperados calculados acá. Mismo esquema que
// funciones-tests.js (app real en Chromium contra el backend-AppsScript.gs
// real sobre un Sheet simulado). Ver README.md para preparar nuevo.html.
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
  await p.evaluate(()=>{ window.open=()=>({document:{write(h){ window.__impreso=h; }, close(){}}}); });
  return p;
}
const esperarGuardado=async p=>{ await p.waitForTimeout(1200); await p.waitForFunction(()=>!hayGuardadoPendiente,null,{timeout:15000}); await p.waitForTimeout(200); };
function sembrar(){
  const obra=(id,code,iibb)=>({id, code, cliente:'Cliente '+code, encargado:'—', fechaInicio:'2025-03-01', estado:'obra en curso',
    presupuesto:{materiaPrima:0,manoObra:0,logistica:0,estadia:0},
    presupuestoDetalle:{mpItems:[],logItems:[],estItems:[],moRoles:[],dias:0,cotizacion:1,cargasSociales:0,factor:0.2,iibbPct:iibb,debCredPct:0.6,ivaPct:21,descuentoPct:0,vendedorModo:'pct',vendedorPct:0,vendedorMonto:0,socio1Nombre:'S1',socio1Pct:0,socio2Nombre:'S2',socio2Pct:0},
    presupuestoResumen:{}, real:{materiaPrima:0,manoObra:0,logistica:0,estadia:0,otros:0}, ingresos:{facturado:0, cobrado:0},
    ingresosList:[], facturasVenta:[], documentos:[], sinCobrosPendientes:false, jornalesConfig:{asignados:[],horasExtra:{},viaje:{},bonos:[],horas:[]}, comisionOverride:null});
  const o=obra('r1','R-1',0.03);
  o.ingresosList=[
    {id:'c1', fecha:'2025-03-10', monto:1150000, medioPago:'Transferencia', retenciones:{iibb:30000, iva:20000}},
    {id:'c2', fecha:'2025-03-20', monto:121000, medioPago:'Efectivo'},
    {id:'c3', fecha:'2025-04-05', monto:242000, medioPago:'Efectivo'},
    {id:'c4', fecha:'2024-03-15', monto:60500, medioPago:'Efectivo'},
  ];
  state.obras.push(o);
  const pg=(id,tipo,cat,monto,iva,forma,fecha,extra)=>({id,tipo,obraId:tipo==='obra'?'r1':null,categoria:cat,concepto:'Prueba '+id,cantidad:1,unitario:monto,ivaAplica:iva,monto,proveedorId:null,numeroFactura:null,fechaFactura:fecha,formaPago:forma,fechaPago:fecha,numeroOC:null,origenFondo:null,pagosRealizados:[{fecha,monto,fondo:null,formaPago:forma,aplicado:true}],...(extra||{})});
  state.pagos.push(
    pg('q1','obra','materiaPrima',121000,true,'Transferencia','2025-03-05'),
    pg('q2','obra','combustible',50000,false,'Efectivo','2025-03-06'),
    pg('q3','fijo','sueldo',300000,false,'Transferencia','2025-03-15'),
    pg('q4','fijo','alquiler',200000,false,'Transferencia','2025-03-16'),
    pg('q5','variable','herramientas',61000,true,'Transferencia','2025-03-17',{percepcionIva:500}),
    pg('q6','stock','stock',80000,false,'Transferencia','2025-03-18',{percepcionGanancias:700}),
    pg('q7','fijo','pagoIva',90000,false,'Transferencia','2025-03-19'),
  );
  state.stockMovimientos.push({id:'sm-r1', fecha:'2025-03-07', tipo:'consumo', stockId:'nada', cantidad:1, obraId:'r1', monto:40000});
  state.movimientosFima.push({id:'mf-r1', fecha:'2025-03-12', fondo:'emergencias', obraId:null, concepto:'Aporte prueba', tipo:'in', monto:100000, subcategoria:''});
  recomputeObraReal(getObra('r1')); recomputeFondos(); renderAll();
}
(async()=>{
  const b=await chromium.launch();
  console.log('R1 — Resultados del mes: estado de resultados, flujo, impuestos e indicadores');
  await withServer(async()=>{
    const A=await tab(b);
    await A.evaluate(sembrar);
    // Esperado, calculado a mano
    const vt=1200000+121000, vn=1200000/1.21+100000, ivaD=vt-vn, iibb=vn*0.03;
    const costos=100000+40000+50000+300000, margen=vn-costos;
    const base=1150000+121000+300000+200000+61000+80000+90000, dc=base*0.006;
    const antes=margen-200000-50000-iibb-dc, gan=antes*0.35, neto=antes-gan;
    const x=await A.evaluate(()=>estadoResultadosMes('2025-03'));
    ok(cerca(x.ventasTotales,vt) && cerca(x.ivaDebito,ivaD) && cerca(x.ventasNetas,vn), `ventas totales ${vt} − IVA débito ${ivaD.toFixed(2)} = ventas netas ${vn.toFixed(2)}`);
    ok(cerca(x.costos.materiaPrima,140000) && cerca(x.costos.logistica,50000), 'materiales sin IVA + stock usado = 140.000; logística 50.000');
    ok(cerca(x.sueldos,300000) && cerca(x.fijos,200000) && cerca(x.variables,50000), 'sueldos 300.000, fijos 200.000, variables 50.000 (sin IVA ni percepción)');
    ok(cerca(x.margenBruto,margen), 'margen bruto = '+margen.toFixed(2)+' ('+x.margenBruto+')');
    ok(cerca(x.iibb,iibb) && cerca(x.debCred,dc), `IIBB ${iibb.toFixed(2)} y débitos/créditos ${dc.toFixed(2)}`);
    ok(cerca(x.resultadoAntesGan,antes) && cerca(x.ganancias,gan) && cerca(x.resultadoNeto,neto), `resultado antes de Ganancias ${antes.toFixed(2)} − Ganancias 35% ${gan.toFixed(2)} = neto ${neto.toFixed(2)}`);
    ok(x.salidas.stock===80000 && x.salidas.impuestos===90000 && x.pagadoImp.iva===90000, 'compras de stock y pago de IVA salen en el flujo, no en el estado de resultados');
    const viejo=await A.evaluate(()=>computeMesResultado('2025-03').resultado);
    ok(cerca(x.totalEntradas,1271000) && cerca(x.totalSalidas,902000) && cerca(x.flujoNeto,369000) && cerca(viejo,x.flujoNeto), 'flujo: entró 1.271.000, salió 902.000, neto 369.000 (igual al resultado de caja de antes)');
    ok(cerca(x.aportesFima,100000), 'aporte a FIMA informativo: 100.000');
    ok(cerca(x.saldoIva, ivaD-21000-10500-20000-500) && cerca(x.saldoIibb, iibb-30000), 'saldo de IVA = débito − crédito − retención − percepción; IIBB − retención');
    ok(cerca(x.percGanancias,700) && cerca(x.saldoGanancias, gan-700), 'percepción de Ganancias de una compra: se descuenta de Ganancias a pagar');
    ok(cerca(x.margenNetoPct, neto/vn) && cerca(x.puntoEquilibrio, 200000/((margen-50000-iibb-dc)/vn)), 'indicadores: margen neto y punto de equilibrio');
    await A.evaluate(()=>{ showView('resultados'); document.getElementById('res-mes').value='2025-03'; renderResultados(); });
    const t=await A.textContent('#view-resultados');
    ok(/Ventas totales \(con IVA\)/.test(t) && /IVA débito/.test(t) && /Ventas netas \(sin IVA\)/.test(t) && /Impuesto a las ganancias/.test(t), 'la pantalla muestra ventas totales, IVA débito, ventas netas e impuesto a las ganancias');
    ok(await A.evaluate(()=>document.querySelectorAll('#res-er thead th').length)===2 && /Marzo 2025/.test(await A.textContent('#res-er thead')), 'muestra solo el mes elegido (sin columnas de otros meses)');
    ok(await A.evaluate(()=>!document.getElementById('res-detalle').open), 'el detalle (cobros, pagos, facturas) queda plegado');
    const kp=await A.evaluate(()=>{ const t=tarjetasMes('2025-03'), r=computeMesResultado('2025-03');
      const pend=state.pagos.filter(p=>pagoEstado(p)!=='pagado' && pagoSaldo(p)>0.005);
      const labels=[...document.querySelectorAll('#res-kpi-row .kpi-label')].map(e=>e.textContent);
      return {t, r:{i:r.totalIngresos,e:r.totalEgresos,s:r.resultado}, nP:pend.length, sP:pend.reduce((a,p)=>a+pagoSaldo(p),0), labels, nota:document.querySelectorAll('#res-kpi-row .kpi-note')[3].textContent, ind:document.getElementById('res-indicadores').textContent}; });
    ok(kp.labels.join('|')==='Ingresos del mes|Egresos del mes|Saldo del mes|Pagos pendientes', 'arriba: ingresos, egresos, saldo del mes y pagos pendientes ('+kp.labels.join(', ')+')');
    ok(cerca(kp.t.ingresos,kp.r.i) && cerca(kp.t.egresos,kp.r.e) && cerca(kp.t.saldo,kp.r.s) && cerca(kp.t.saldo,369000), 'ingresos, egresos y saldo = los de siempre (saldo 369.000)');
    ok(kp.nP>0 && kp.t.nPendientes===kp.nP && cerca(kp.t.pendiente,kp.sP) && new RegExp('^'+kp.nP+' factura').test(kp.nota), `pagos pendientes: saldo de todas las facturas sin pagar (${kp.nP}, sin importar la fecha)`);
    ok(/Ventas netas \(sin IVA\)/.test(kp.ind) && /Resultado neto/.test(kp.ind) && /Saldo de IVA/.test(kp.ind), 'ventas netas, resultado neto y saldo de IVA pasan a Indicadores');
    await A.evaluate(()=>imprimirResultadosMes());
    ok(await A.evaluate(()=>/Estado de resultados/.test(window.__impreso) && /Flujo de fondos/.test(window.__impreso) && /Indicadores/.test(window.__impreso) && /Pagos pendientes/.test(window.__impreso) && /Saldo del mes/.test(window.__impreso)), 'PDF del mes con las tarjetas y los cuatro cuadros');
    // Alícuotas editables y guardadas
    await A.evaluate(()=>openModalImpuestosConfig());
    await A.fill('#f-imp-gan','30'); await A.click('#modal-content .modal-actions button.btn-primary');
    ok(await A.evaluate(([a])=>Math.abs(estadoResultadosMes('2025-03').ganancias - a*0.30)<0.02, [antes]), 'Ganancias al 30% después de editar la alícuota');
    await esperarGuardado(A);
    const d=await dump();
    ok(d.datosEmpresa && d.datosEmpresa.impuestosConfig && d.datosEmpresa.impuestosConfig.gananciasPct===30, 'la alícuota queda guardada en la planilla');
    const B=await tab(b);
    ok(await B.evaluate(()=>impuestosConfig().gananciasPct)===30, 'otra pestaña la lee igual');
    // Obra: ventas totales, IVA débito y ventas netas
    await A.evaluate(()=>goToObra('r1'));
    const to=await A.textContent('#obra-detail-content');
    ok(/Ventas totales \(con IVA\)/.test(to) && /IVA débito/.test(to) && /Ventas netas \(sin IVA\)/.test(to), 'el estado de resultados de la obra también muestra ventas totales, IVA débito y ventas netas');
    // Resumen anual
    const an=await A.evaluate(()=>{ const r=resumenDelAnio('2025'); const s=k=>r.porMes.reduce((a,x)=>a+x[k],0); return {vn:r.tot.ventasNetas, sVn:s('ventasNetas'), rn:r.tot.resultadoNeto, sRn:s('resultadoNeto'), fl:r.tot.flujoNeto, sFl:s('flujoNeto'), abr:r.porMes[3].ventasNetas, mat:r.tot.costos.materiaPrima}; });
    ok(cerca(an.vn,an.sVn) && cerca(an.rn,an.sRn) && cerca(an.fl,an.sFl), 'total del año = suma de los 12 meses (ventas netas, resultado neto, flujo)');
    ok(cerca(an.abr,200000) && cerca(an.vn,vn+200000) && cerca(an.mat,140000), 'abril suma sus ventas netas (200.000) al total del año');
    await A.evaluate(()=>{ showView('anual'); setAnioResumen('2025'); });
    const ta=await A.textContent('#view-anual');
    ok(/Ventas totales \(con IVA\)/.test(ta) && /Flujo neto/.test(ta) && /Saldo de IVA/.test(ta) && /Margen neto/.test(ta) && /Total 2024/.test(ta), 'el Resumen anual tiene los cuatro cuadros y el año anterior');
    ok(/R-1/.test(await A.textContent('#anual-obras')), 'obras del año');
    await A.evaluate(()=>imprimirAnual());
    ok(await A.evaluate(()=>/Estado de resultados/.test(window.__impreso) && /R-1/.test(window.__impreso)), 'PDF anual');
    if(process.env.SHOT_DIR){ await A.evaluate(()=>{ showView('resultados'); document.getElementById('res-mes').value='2025-03'; renderResultados(); }); await A.screenshot({path:process.env.SHOT_DIR+'/shot-resultados.png', fullPage:true}).catch(()=>{});
      await A.evaluate(()=>{ showView('anual'); setAnioResumen('2025'); }); await A.screenshot({path:process.env.SHOT_DIR+'/shot-anual.png', fullPage:true}).catch(()=>{}); }
    // Celular: sin desborde de costado
    const M=await tab(b, 390);
    await M.evaluate(sembrar);
    for(const v of ['resultados','anual']){
      await M.evaluate(v2=>{ showView(v2); if(v2==='resultados'){ document.getElementById('res-mes').value='2025-03'; renderResultados(); } else setAnioResumen('2025'); }, v);
      const w=await M.evaluate(()=>document.documentElement.scrollWidth);
      ok(w<=391, `a 390px, ${v} no se desborda de costado (${w})`);
    }
    if(process.env.SHOT_DIR){ await M.evaluate(()=>{ showView('resultados'); document.getElementById('res-mes').value='2025-03'; renderResultados(); }); await M.screenshot({path:process.env.SHOT_DIR+'/shot-resultados-390.png', fullPage:true}).catch(()=>{}); }
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK');
  process.exit(fails?1:0);
})();
