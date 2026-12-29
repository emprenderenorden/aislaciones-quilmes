// Pruebas de vacaciones en Jornales: se cargan por rango desde Jornales, los
// días quedan bloqueados (grilla, cuadro de la obra y asistencia del
// celular), el mensual cobra igual y conserva el presentismo, el personal
// por día no las cobra. App real contra el backend real simulado.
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
(async()=>{
  const b=await chromium.launch();
  console.log('V1 — Vacaciones');
  await withServer(async()=>{
    const A=await tab(b);
    await A.evaluate(()=>{
      const ana=getTrabajador('t1'); ana.sueldoMensual=1000000; ana.tipo='mensual'; ana.valores={...(ana.valores||{}), presentismo:50000};
      const beto=getTrabajador('t2'); beto.tipo='dia'; beto.valorDia=40000;
      state.datosEmpresa.valoresJornales={...VALORES_JORNALES_DEFAULT};
      setDiaEn('t1','2026-11-05',{estado:'trabajado',obraId:'ob1'});
      setDiaEn('t2','2026-11-02',{estado:'trabajado',obraId:'ob1'});
      setDiaEn('t2','2026-11-03',{estado:'trabajado',obraId:'ob1'});
      setDiaEn('t2','2026-11-20',{estado:'trabajado',obraId:'ob1'});
      renderAll(); showView('jornales');
    });
    const antes=await A.evaluate(()=>sueldoPorQuincena(getTrabajador('t1'),'2026-11'));
    await A.click('text=+ Vacaciones');
    ok(await A.isVisible('#f-vac-trab'), 'el botón "+ Vacaciones" abre el formulario');
    await A.selectOption('#f-vac-trab','t1'); await A.fill('#f-vac-desde','2026-11-02'); await A.fill('#f-vac-hasta','2026-11-15'); await A.fill('#f-vac-nota','Verano');
    let conf=''; A.removeAllListeners('dialog'); A.on('dialog',d=>{ conf=d.message(); d.accept(); });
    await A.click('button:has-text("Cargar vacaciones")');
    ok(/1 día cargado/.test(conf)&&/05\/11: Trabajado en obra/.test(conf), 'avisa el día ya trabajado que se reemplaza');
    let r=await A.evaluate(()=>({per:periodosVacaciones('t1'), d5:diaJornal('t1','2026-11-05').cell}));
    ok(r.per.length===1&&r.per[0].desde==='2026-11-02'&&r.per[0].hasta==='2026-11-15'&&r.per[0].dias===14&&r.per[0].nota==='Verano', '14 días de vacaciones cargados como un período');
    ok(r.d5.estado==='vacaciones'&&!r.d5.obraId, 'el día trabajado del rango pasó a vacaciones');
    const desp=await A.evaluate(()=>sueldoPorQuincena(getTrabajador('t1'),'2026-11'));
    ok(cerca(desp.q1,500000)&&cerca(desp.q2,550000)&&cerca(antes.q1,desp.q1)&&cerca(antes.q2,desp.q2), `en blanco cobra igual y con presentismo (${desp.q1} / ${desp.q2})`);
    // Por día: no se pagan
    await A.evaluate(()=>{ openModalVacaciones(null); document.getElementById('f-vac-trab').value='t2'; document.getElementById('f-vac-desde').value='2026-11-02'; document.getElementById('f-vac-hasta').value='2026-11-06'; submitVacaciones('',''); });
    r=await A.evaluate(()=>{ const d=desgloseQuincena(getTrabajador('t2'),'2026-11',1); return {dias:d.diasTrabajados, total:d.total, q2:desgloseQuincena(getTrabajador('t2'),'2026-11',2).total}; });
    ok(r.dias===0&&r.total===0&&cerca(r.q2,40000), 'por día: los días de vacaciones no se pagan (1ª quincena $0, 2ª el día trabajado)');
    // Grilla bloqueada
    await A.evaluate(()=>{ viewedWeek='2026-11-02'; renderJornales(); });
    const clases=await A.$$eval('#jornales-body tr:has-text("Ana") .day-box',x=>x.map(e=>e.className.replace('day-box ','')));
    ok(clases.length===7&&clases.every(c=>c==='vacaciones'), 'en la grilla semanal se ven de otro color');
    const color=await A.$eval('#jornales-body tr:has-text("Ana") .day-box',e=>getComputedStyle(e).backgroundColor);
    ok(color==='rgb(59, 111, 196)', 'color propio de vacaciones ('+color+')');
    await A.click('#jornales-body tr:has-text("Ana") .day-box >> nth=2');
    r=await A.evaluate(()=>({c:diaJornal('t1','2026-11-04').cell.estado, toast:document.body.textContent.includes('Está de vacaciones')}));
    ok(r.c==='vacaciones'&&r.toast, 'un click en la grilla no lo cambia y avisa');
    ok(/1\D*\d*\s*$/.test('1')&&/>\s*7\s*</.test(await A.innerHTML('#jornales-body tr:has-text("Ana")')), 'columna Vacac. con 7 días esa semana');
    // Cuadro de la obra
    await A.evaluate(()=>{ obraJornalesWeek['ob1']='2026-11-02'; cycleDiaObra('t1','2026-11-02',1,'ob1'); });
    ok(await A.evaluate(()=>diaJornal('t1','2026-11-03').cell.estado)==='vacaciones', 'desde el cuadro de la obra tampoco se puede marcar');
    const htmlObra=await A.evaluate(()=>renderObraJornalesCard(getObra('ob1')));
    ok((htmlObra.match(/day-box vacaciones/g)||[]).length>=7, 'el cuadro de la obra muestra los días de vacaciones');
    await A.evaluate(()=>{ setAsistencia('t1','2026-11-09','trabajado'); setAsistenciaObra('t1','2026-11-09','ob1'); });
    ok(await A.evaluate(()=>diaJornal('t1','2026-11-09').cell.estado)==='vacaciones', 'la asistencia del día tampoco lo cambia');
    // Historial y detalle
    await A.evaluate(()=>{ document.getElementById('jh-mes').value='2026-11'; renderJornalesHistorial(); });
    const hist=await A.textContent('#jornales-historial-body tr:has-text("Ana")');
    ok(/Vacaciones/.test(hist), 'link "Vacaciones" en el historial');
    const celdas=await A.$$eval('#jornales-historial-body tr:has-text("Ana") td',t=>t.map(x=>x.textContent.trim()));
    const ths=await A.$$eval('#view-jornales thead tr',t=>[...t[1].querySelectorAll('th')].map(x=>x.textContent.trim()));
    ok(celdas[ths.indexOf('Vacaciones')]==='14', 'columna Vacaciones del historial: 14');
    let det=await A.evaluate(()=>desgloseSueldoHtml(getTrabajador('t1'),'2026-11'));
    ok(/Vacaciones \(14 días\): 02\/11 al 15\/11 — cobra el sueldo normal/.test(det), 'detalle de sueldo con las fechas de vacaciones');
    det=await A.evaluate(()=>desgloseSueldoHtml(getTrabajador('t2'),'2026-11'));
    ok(/no se pagan/.test(det), 'detalle del personal por día: no se pagan');
    await A.evaluate(()=>{ getTrabajador('t2').valores={...(getTrabajador('t2').valores||{}), pagoSemanal:1}; });
    det=await A.evaluate(()=>desgloseSueldoHtml(getTrabajador('t2'),'2026-11'));
    ok(/Vacaciones \(no se pagan\): 02\/11 al 06\/11/.test(det), 'detalle semanal con las vacaciones');
    // Editar (cortar antes)
    await A.evaluate(()=>{ openModalVacaciones('t1','2026-11-02'); document.getElementById('f-vac-hasta').value='2026-11-10'; submitVacaciones('t1','2026-11-02'); });
    r=await A.evaluate(()=>({per:periodosVacaciones('t1'), d12:diaJornal('t1','2026-11-12').cell.estado}));
    ok(r.per.length===1&&r.per[0].dias===9&&r.d12==='sin_obra', 'editar: cortar las vacaciones al 10/11 libera los días siguientes');
    // Vacaciones en curso hoy
    const hoy=await A.evaluate(()=>today());
    await A.evaluate((hoy)=>{ openModalVacaciones(null); document.getElementById('f-vac-trab').value='t2'; document.getElementById('f-vac-desde').value=hoy; document.getElementById('f-vac-hasta').value=addDays(hoy,3); submitVacaciones('',''); viewedWeek=CURRENT_WEEK; renderJornales(); }, hoy);
    ok(/De vacaciones hasta el/.test(await A.textContent('#jornales-body tr:has-text("Beto")')), 'la grilla avisa quién está de vacaciones hoy');
    const optAsignar=await A.evaluate(()=>{ getObra('ob1').jornalesConfig.asignados=['t1']; return renderObraJornalesCard(getObra('ob1')); });
    ok(/Beto \(de vacaciones hasta el/.test(optAsignar), 'al asignar a una obra figura que está de vacaciones');
    await A.evaluate(()=>{ getObra('ob1').jornalesConfig.asignados=['t1','t2']; renderAll(); });
    await esperarGuardado(A);
    let s=await dump();
    const vacGuardadas=s.jornales.flatMap(j=>j.dias.filter(d=>d.estado==='vacaciones').map(()=>j.trabajadorId));
    ok(vacGuardadas.filter(x=>x==='t1').length===9&&vacGuardadas.filter(x=>x==='t2').length===9, 'quedan guardadas en la planilla ('+vacGuardadas.length+' días)');
    const B=await tab(b,390);
    r=await B.evaluate(()=>({p1:periodosVacaciones('t1').length, p2:periodosVacaciones('t2').length}));
    ok(r.p1===1&&r.p2===2, 'otra pestaña las ve igual');
    await B.evaluate(()=>{ showView('jornales'); asisFecha=today(); renderAsistenciaDia(); });
    const filaBeto=await B.$eval('#asistencia-dia', e=>[...e.querySelectorAll('.asis-fila')].find(f=>f.textContent.includes('Beto')).innerHTML);
    ok(/asis-vac/.test(filaBeto)&&!/asis-btn/.test(filaBeto), 'asistencia del celular: "De vacaciones" sin botones');
    await B.evaluate(()=>openModalVacaciones(null));
    const w=await B.evaluate(()=>document.documentElement.scrollWidth);
    ok(w<=392, 'a 390px el formulario no se desborda ('+w+')');
    await B.evaluate(()=>closeModal());
    // Quitar
    await A.evaluate(()=>quitarVacaciones('t1','2026-11-02'));
    ok(await A.evaluate(()=>periodosVacaciones('t1').length)===0 && await A.evaluate(()=>diaJornal('t1','2026-11-04').cell.estado)==='sin_obra', 'quitar deja los días libres');
    await esperarGuardado(A);
    s=await dump();
    ok(!s.jornales.some(j=>j.trabajadorId==='t1'&&j.dias.some(d=>d.estado==='vacaciones')), 'el quitado queda guardado');
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK');
  process.exit(fails?1:0);
})();
