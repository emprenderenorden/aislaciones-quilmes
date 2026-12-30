// Etapa 2 de la reunión con el dueño: Ganancias sumado al precio en el
// armador, presupuesto para el cliente (solo ítems con el nombre que elige el
// dueño y precios que suman el total, observaciones libres, BORRADOR) y
// remito de finalización. App real contra el backend real simulado.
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
(async()=>{
  const b=await chromium.launch();
  await withServer(async()=>{
    const A=await tab(b);
    console.log('G1 — Ganancias sumado al precio');
    await A.evaluate(()=>{
      state.datosEmpresa.nombre='AISLACIONES QUILMES S.R.L.'; state.datosEmpresa.cuit='30-71768952-2'; state.datosEmpresa.condicionImpositiva='Responsable Inscripto';
      openPresupuestoBuilder();
      document.getElementById('pb-code').value='X-990'; document.getElementById('pb-cliente').value='YPF';
      buildState.mpItems=[{detalle:'MANTAS DE LANA 50 MM',cantidad:50,unitario:30000},{detalle:'CHAPA DE ALUMINIO',cantidad:1,unitario:1000000},{detalle:'TORNILLOS',cantidad:5000,unitario:40}];
      renderItemsTable('mp');
      document.getElementById('pb-dias').value=0; document.getElementById('pb-cargas-sociales').value=0;
      document.getElementById('pb-benef').value=100; document.getElementById('pb-vendedor-pct').value=0;
      recomputeBuildTotals();
    });
    let c=await A.evaluate(()=>({...buildState.computed, gan:document.getElementById('pb-ganancias').value}));
    ok(c.gan==='35', 'Ganancias arranca en 35% (de ⚙ Alícuotas)');
    ok(cerca(c.costosARS,2700000) && cerca(c.beneficioARS,2700000), 'costos y beneficio 2.700.000');
    ok(cerca(c.impGanancias, 2700000*35/65), 'Ganancias en el precio = beneficio × 35/65 ('+c.impGanancias.toFixed(2)+')');
    ok(cerca(c.gananciaNeta, 2700000), 'pagado Ganancias, a repartir queda el beneficio');
    let sum=await A.innerHTML('#pb-summary');
    ok(/Ganancias \(35%/.test(sum) && /Impuesto a las ganancias \(35%\)/.test(sum), 'el resumen muestra Ganancias en impuestos y en la ganancia');
    await A.evaluate(()=>{ document.getElementById('pb-ganancias').value=0; recomputeBuildTotals(); });
    c=await A.evaluate(()=>buildState.computed);
    ok(cerca(c.impGanancias,0) && cerca(c.gananciaNeta,2700000), 'con 0% no suma nada (como antes)');
    await A.evaluate(()=>{ document.getElementById('pb-ganancias').value=35; recomputeBuildTotals(); });

    console.log('G2 — Presupuesto para el cliente desde el armador');
    await A.evaluate(()=>openPresupuestoCliente('build'));
    ok(await A.evaluate(()=>document.getElementById('view-prescliente').classList.contains('active')), 'abre la pantalla aparte');
    let it=await A.evaluate(()=>pcState.datos.items.map(i=>i.descripcion));
    ok(it.length===3 && it[0]==='MANTAS DE LANA 50 MM', 'arranca con los materiales copiados');
    await A.evaluate(()=>{
      const d=pcState.datos; d.items[0].descripcion='AISLACION DIAM 2" X 40 MM LANA MINERAL (ZONA NORTE)'; d.items[0].cantidad=120;
      d.items[1].descripcion='AISLACION Y TRACEADO DIAM 4"'; d.items[1].cantidad=60; d.items[1].ref=20000;
      pcQuitarItem(d.items[2].id);
      document.getElementById('pc-razon').value='YPF S.A.'; pcSet('cliente.razon','YPF S.A.'); pcSet('cliente.cuit','30-54668997-9'); pcSet('cliente.domicilio','Macacha Güemes 515, CABA');
      pcSet('observaciones','APERTURA:\nMATERIALES 60%\nCONDICIONES GENERALES\n1-Validez de la oferta: 5 días hábiles.');
      renderPresupuestoCliente();
    });
    let r=await A.evaluate(()=>{ const t=pcTotales(); return {...pcLineas(pcState.datos,t), sinIva:t.sinIva}; });
    ok(Math.abs(r.bruto-r.sinIva)<1, 'los ítems suman el presupuesto sin IVA ('+r.bruto+' vs '+r.sinIva.toFixed(2)+')');
    ok(cerca(r.lineas[0].importe/r.lineas[1].importe, (120*30000)/(60*20000)), 'reparte en proporción al precio de referencia');
    ok(cerca(r.impuestos, r2c(r.bruto*0.21)), 'impuestos = IVA 21%');
    await A.evaluate(()=>imprimirPresupuestoCliente());
    let h=await A.evaluate(()=>window.__impreso);
    ok(/PRESUPUESTO/.test(h) && /BORRADOR/.test(h), 'PDF de presupuesto con marca BORRADOR (obra nueva)');
    ok(/ZONA NORTE/.test(h) && !/TORNILLOS/.test(h) && !/MANTAS/.test(h), 'solo los ítems renombrados, sin los materiales de costo');
    ok(!/Log[ií]stica|Mano de obra|Beneficio/i.test(h.replace(/Observaciones[\s\S]*/,'')), 'no figuran logística, mano de obra ni beneficio');
    ok(/Bruto:/.test(h) && /Impuestos:/.test(h) && /Total:/.test(h) && /APERTURA/.test(h) && /YPF S\.A\./.test(h) && /30-71768952-2/.test(h), 'bruto/impuestos/total, observaciones, cliente y CUIT de la empresa');
    ok(!/% Dto/.test(h), 'sin descuento no sale la columna % Dto.');
    await A.evaluate(()=>{ showView('presupuesto'); savePresupuesto(); });
    await esperarGuardado(A);
    let s=await dump(); let ob=s.obras.find(o=>o.code==='X-990');
    ok(ob && ob.presupuestoDetalle.clientePres && ob.presupuestoDetalle.clientePres.items.length===2 && ob.presupuestoDetalle.gananciasPct===35, 'se guarda en la planilla junto con el presupuesto');
    ok(ob && cerca(ob.presupuestoResumen.gananciaNeta, 2700000) && cerca(ob.presupuestoResumen.ganancias, 2700000*35/65), 'resumen guardado con Ganancias');
    const er=await A.evaluate((id)=>{ const e=obraEstadoResultados(getObra(id)); return e.pres; }, ob.id);
    ok(cerca(er.gananciaNeta,2700000) && cerca(er.gananciaAntesGanancias, 2700000/0.65), 'estado de resultados de la obra: presupuestado cierra con el armador');

    console.log('G3 — Desde la obra, descuento y aprobado');
    await A.evaluate((id)=>{ openPresupuestoBuilder(id); document.getElementById('pb-descuento').value=10; savePresupuesto(); }, ob.id);
    await A.evaluate((id)=>{ aceptarPresupuesto(id); }, ob.id);
    await A.evaluate((id)=>openPresupuestoCliente(id), ob.id);
    it=await A.evaluate(()=>pcState.datos.items.map(i=>i.descripcion));
    ok(it[0].includes('ZONA NORTE'), 'conserva los nombres al cambiar los costos');
    r=await A.evaluate(()=>{ const t=pcTotales(); return {...pcLineas(pcState.datos,t), sinIva:t.sinIva}; });
    ok(Math.abs(r.bruto-r.sinIva)<1, 'se reajusta al total nuevo con descuento');
    await A.evaluate(()=>{ pcSet('observaciones','Texto de esta obra'); pcGuardar(); imprimirPresupuestoCliente(); });
    h=await A.evaluate(()=>window.__impreso);
    ok(/% Dto/.test(h) && /10,00/.test(h) && !/BORRADOR/.test(h), 'aprobado sin marca, con % Dto. 10');
    await esperarGuardado(A);
    s=await dump(); ob=s.obras.find(o=>o.code==='X-990');
    ok(ob.presupuestoDetalle.clientePres.observaciones==='Texto de esta obra', '"Guardar" desde la obra queda en la planilla');
    await A.evaluate(()=>{ state.obras.push({id:'ob9', code:'X-991', cliente:'YPF', encargado:'', fechaInicio:'2026-12-01', estado:'borrador', presupuestoDetalle:null, presupuesto:{materiaPrima:0,manoObra:0,logistica:0,estadia:0}, presupuestoResumen:{}, real:{materiaPrima:0,manoObra:0,logistica:0,estadia:0,otros:0}, ingresos:{facturado:0,cobrado:0}, ingresosList:[], facturasVenta:[], documentos:[], jornalesConfig:{asignados:[],horasExtra:{},viaje:{}}}); openPresupuestoCliente('ob9'); });
    let d9=await A.evaluate(()=>pcState.datos);
    ok(d9.observaciones==='Texto de esta obra' && d9.cliente.cuit==='30-54668997-9', 'otra obra del mismo cliente arranca con sus datos y las últimas observaciones');

    console.log('G4 — Remito de finalización');
    await A.evaluate((id)=>openModalRemito(id), ob.id);
    let v=await A.evaluate(()=>({n:document.getElementById('rm-numero').value, obs:document.getElementById('rm-obs').value, items:remitoItemsTmp.length, razon:document.getElementById('rm-razon').value}));
    ok(v.n==='' && /PRESUPUESTO: X-990/.test(v.obs) && v.items===2 && v.razon==='YPF S.A.', 'propone observaciones, ítems y cliente del presupuesto');
    await A.evaluate((id)=>{ document.getElementById('rm-numero').value='X-0001-00000563'; document.getElementById('rm-po').value='4500123456'; submitRemito(id,true); }, ob.id);
    h=await A.evaluate(()=>window.__impreso);
    ok(/REMITO/.test(h) && /no válido/.test(h) && /X-0001-00000563/.test(h) && /PURCHASE ORDER: 4500123456/.test(h) && /Recibí conforme/.test(h), 'PDF de remito con X, número, PO y recibí conforme');
    ok(!/Precio|Importe|Total:/.test(h), 'el remito no tiene precios');
    await A.evaluate(()=>openModalRemito('ob9'));
    v=await A.evaluate(()=>document.getElementById('rm-numero').value);
    ok(v==='X-0001-00000564', 'el siguiente remito propone el número siguiente ('+v+')');
    await A.evaluate(()=>closeModal());
    await esperarGuardado(A);
    s=await dump(); ob=s.obras.find(o=>o.code==='X-990');
    ok(ob.presupuestoDetalle.remito && ob.presupuestoDetalle.remito.numero==='X-0001-00000563', 'remito guardado en la planilla');

    console.log('G5 — Datos de la empresa, otra pestaña y celular');
    await A.evaluate(()=>{ openModalConfigEmpresa(); document.getElementById('f-emp-iibb').value='30717689522'; document.getElementById('f-emp-inicio').value='01/09/2022'; submitConfigEmpresa(); });
    await esperarGuardado(A);
    s=await dump();
    ok(s.datosEmpresa.ingBrutos==='30717689522' && s.datosEmpresa.inicioActividades==='01/09/2022', 'Ing. Brutos e inicio de actividades guardados');
    const B=await tab(b);
    await B.evaluate(()=>{ const o=state.obras.find(x=>x.code==='X-990'); openPresupuestoCliente(o.id); imprimirPresupuestoCliente(); });
    h=await B.evaluate(()=>window.__impreso);
    ok(/ZONA NORTE/.test(h) && /30717689522/.test(h) && /01\/09\/2022/.test(h), 'otra pestaña imprime lo mismo, con Ing. Brutos e inicio de actividades');
    const C=await tab(b,390);
    await C.evaluate(()=>{ const o=state.obras.find(x=>x.code==='X-990'); openPresupuestoCliente(o.id); });
    await C.waitForTimeout(300);
    ok(await C.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1), 'a 390px no se desborda');
  });
  await b.close();
  console.log(fails?`\n${fails} FALLAS`:'\nTODO OK');
  process.exit(fails?1:0);
})();
function r2c(n){ return Math.round(n*100)/100; }
