// Presentismo por trabajador: monto propio en Editar trabajador (no hay
// general), automático según faltas en la 2ª quincena, y cambio a mano por
// mes desde el historial de Jornales (Pagar / No pagar / Automático), sin
// obra. El personal por día no tiene presentismo. Mismo esquema que las
// demás suites (app real contra el backend real simulado).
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
const MES='2026-11';
(async()=>{
  const b=await chromium.launch();
  console.log('P1 — Presentismo por trabajador');
  await withServer(async()=>{
    const A=await tab(b);
    await A.evaluate((MES)=>{
      const ana=getTrabajador('t1'); ana.tipo='mensual'; ana.sueldoMensual=1000000;
      const beto=getTrabajador('t2'); beto.tipo='mensual'; beto.sueldoMensual=800000;
      state.trabajadores.push({id:'t3', nombre:'Ciro', puesto:'Lanero', tipo:'dia', sueldoMensual:0, valorDia:40000, valores:{}});
      state.datosEmpresa.valoresJornales = {...VALORES_JORNALES_DEFAULT, presentismo:99999}; // un general viejo no se usa
      setDiaEn('t1', MES+'-05', {estado:'trabajado', obraId:'ob1'});
      setDiaEn('t2', MES+'-06', {estado:'ausente', obraId:null});
      setDiaEn('t3', MES+'-05', {estado:'trabajado', obraId:'ob1'});
      renderAll(); showView('jornales');
    }, MES);
    ok(await A.evaluate(M=>desgloseQuincena(getTrabajador('t1'),M,2).presentismo===0 && !desgloseQuincena(getTrabajador('t1'),M,2).presentismoAplica, MES), 'sin monto propio no cobra presentismo (el general viejo no cuenta)');
    await A.click('text=⚙ Valores de jornales');
    ok(!(await A.isVisible('#f-vj-presentismo')) && await A.isVisible('#f-vj-faltasPermitidas'), 'en Valores de jornales ya no está el presentismo; sí las faltas permitidas');
    await A.evaluate(()=>closeModal());
    // Cargar desde Editar trabajador
    await A.evaluate(()=>openModalTrabajador('t1'));
    ok(await A.isVisible('#f-trab-pres') && !(await A.isVisible('#f-trab-val-presentismo')), 'Editar trabajador tiene "Presentismo mensual ($)" junto al sueldo');
    await A.fill('#f-trab-pres','60000'); await A.click('#modal-content .modal-actions button.btn-primary');
    await A.evaluate(()=>openModalTrabajador('t2'));
    await A.fill('#f-trab-pres','45000'); await A.click('#modal-content .modal-actions button.btn-primary');
    await A.evaluate(()=>openModalTrabajador('t3'));
    ok(!(await A.isVisible('#f-trab-pres')), 'al personal por día no se le ofrece presentismo');
    await A.evaluate(()=>closeModal());
    const r = await A.evaluate(M=>({a1:desgloseQuincena(getTrabajador('t1'),M,1).presentismo, a2:desgloseQuincena(getTrabajador('t1'),M,2).presentismo, b2:desgloseQuincena(getTrabajador('t2'),M,2).presentismo, c:presentismoDelMes(getTrabajador('t3'),M).monto, q:sueldoPorQuincena(getTrabajador('t1'),M)}), MES);
    ok(r.a1===0 && r.a2===60000 && cerca(r.q.q2, 560000), 'Ana sin faltas: 60.000 en la 2ª quincena (2ª = 560.000)');
    ok(r.b2===0, 'Beto con una ausencia: automático no corresponde');
    ok(r.c===0, 'el personal por día no tiene presentismo');
    // Historial
    await A.evaluate(M=>{ document.getElementById('jh-mes').value=M; renderJornalesHistorial(); }, MES);
    const filas = await A.evaluate(()=>[...document.querySelectorAll('#jornales-historial-body tr')].map(tr=>tr.textContent));
    ok(await A.evaluate(()=>[...document.querySelectorAll('#jornales-historial')].length>=0) && /Presentismo/.test(await A.evaluate(()=>document.getElementById('jornales-historial-body').closest('table').querySelector('thead').textContent)), 'columna Presentismo en el historial');
    const fAna = filas.find(t=>/Ana/.test(t)), fCiro=filas.find(t=>/Ciro/.test(t)), fTot=filas[filas.length-1];
    ok(/\$ 60\.000,00Cambiar/.test(fAna) && !/Cambiar/.test(fCiro) && /\$ 60\.000,00/.test(fTot), 'muestra 60.000 para Ana con "Cambiar", nada para el personal por día, y el total');
    // Beto: pagar a mano
    await A.evaluate(M=>openModalPresentismo('t2',M), MES);
    ok(/no le corresponde: 1 ausencia/.test(await A.textContent('#modal-content')), 'el formulario explica por qué no le corresponde automáticamente');
    ok(!(await A.isVisible('#f-pres-monto')), 'en Automático no pide monto');
    await A.check('input[name=f-pres-modo][value=pagar]');
    ok(await A.inputValue('#f-pres-monto')==='45000', 'al elegir Pagar propone su monto (45.000)');
    await A.fill('#f-pres-monto','30000'); await A.click('#modal-content .modal-actions button.btn-primary');
    ok(await A.evaluate(M=>desgloseQuincena(getTrabajador('t2'),M,2).presentismo, MES)===30000, 'pagado a mano: 30.000 en la 2ª quincena aunque faltó');
    ok(await A.evaluate(M=>presentismoDelMes(getTrabajador('t2'),'2026-12').modo, MES)==='auto', 'el cambio vale solo para ese mes');
    // Ana: no pagar
    await A.evaluate(M=>openModalPresentismo('t1',M), MES);
    await A.check('input[name=f-pres-modo][value=no]'); await A.click('#modal-content .modal-actions button.btn-primary');
    ok(await A.evaluate(M=>desgloseQuincena(getTrabajador('t1'),M,2).presentismo, MES)===0, 'No pagar: Ana queda sin presentismo ese mes');
    await A.evaluate(M=>openModalDetalleSueldo('t1',M), MES);
    ok(/no se paga \(elegido a mano\)/.test(await A.textContent('#modal-content')), 'el detalle de sueldo lo aclara');
    await A.evaluate(M=>openModalDetalleSueldo('t2',M), MES);
    ok(/Presentismo del mes \(cargado a mano\)/.test(await A.textContent('#modal-content')) && /30\.000,00/.test(await A.textContent('#modal-content')), 'y el pagado a mano también');
    await A.evaluate(()=>closeModal());
    // Costos fijos: la fila de jornales 2ª quincena incluye el presentismo
    const q2tot = await A.evaluate(M=>state.trabajadores.reduce((a,t)=>a+sueldoPorQuincena(t,M).q2,0), MES);
    ok(cerca(q2tot, 500000 + 400000 + 30000), 'total de la 2ª quincena (lo que va a Costos fijos) suma el presentismo pagado a mano ('+q2tot+')');
    // Editar el trabajador no borra lo elegido a mano
    await A.evaluate(()=>openModalTrabajador('t2')); await A.click('#modal-content .modal-actions button.btn-primary');
    ok(await A.evaluate(M=>presentismoDelMes(getTrabajador('t2'),M).monto, MES)===30000, 'guardar Editar trabajador conserva el presentismo cargado a mano');
    // Volver a automático
    await A.evaluate(M=>openModalPresentismo('t1',M), MES);
    await A.check('input[name=f-pres-modo][value=auto]'); await A.click('#modal-content .modal-actions button.btn-primary');
    ok(await A.evaluate(M=>desgloseQuincena(getTrabajador('t1'),M,2).presentismo, MES)===60000 && await A.evaluate(()=>!getTrabajador('t1').valores.presentismoMes), 'volver a Automático: vuelve a 60.000 y no queda nada guardado del cambio');
    // costo de la obra no cambia por el presentismo
    ok(await A.evaluate(M=>{ const t=getTrabajador('t1'); const c0=obraJornalesCostoReal(getObra('ob1')); t.valores.presentismo=500000; const c1=obraJornalesCostoReal(getObra('ob1')); t.valores.presentismo=60000; return c0===c1; }, MES), 'el presentismo no se carga a ninguna obra');
    await esperarGuardado(A);
    const D = await dump();
    const sa=D.trabajadores.find(t=>t.id==='t1'), sb=D.trabajadores.find(t=>t.id==='t2');
    ok(sa.valores.presentismo===60000 && sb.valores.presentismo===45000 && sb.valores.presentismoMes && sb.valores.presentismoMes[MES].monto===30000, 'queda guardado en la planilla (monto de cada uno y el cambio del mes)');
    const B=await tab(b);
    ok(await B.evaluate(M=>desgloseQuincena(getTrabajador('t2'),M,2).presentismo===30000 && desgloseQuincena(getTrabajador('t1'),M,2).presentismo===60000, MES), 'otra pestaña calcula igual');
    await B.close();
    const M=await tab(b,390);
    await M.evaluate(()=>showView('jornales'));
    await M.evaluate(m=>openModalPresentismo('t1',m), MES);
    const w = await M.evaluate(()=>document.documentElement.scrollWidth);
    ok(w<=391, `a 390px el formulario no desborda (${w})`);
    await M.close(); await A.close();
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK');
  process.exit(fails?1:0);
})();
