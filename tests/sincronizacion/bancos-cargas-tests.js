// Pruebas de (1) bancos en los medios de pago y en la hoja de Pagos del
// viernes (Galicia / BBVA, sin eCheq aparte, elegir la cuenta y marcar pagado
// desde la hoja) y (2) cargas sociales F931 + fondo de desempleo por
// trabajador en blanco, repartidas a las obras por días trabajados. Mismo
// esquema que viernes-tests.js (app real contra el backend real simulado).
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
  console.log('B1 — bancos en los medios de pago y en Pagos del viernes');
  await withServer(async()=>{
    const A=await tab(b);
    const F=await A.evaluate(()=>today());
    // Formularios: bancos y sin eCheq
    const opts=await A.evaluate(()=>{ openModalCompra(); const o=[...document.querySelectorAll('#f-salida option')].map(x=>x.value); closeModal(); return o; });
    ok(opts.includes('Transferencia Galicia')&&opts.includes('Transferencia BBVA')&&opts.includes('FIMA|obras')&&!opts.includes('eCheq')&&!opts.includes('Transferencia'), 'Cargar gasto: un solo "Sale de" con Galicia / BBVA / efectivo / fondos FIMA y sin eCheq ('+opts.join(', ')+')');
    await A.evaluate((F)=>{
      state.proveedores.push({id:'prA',nombre:'Edenor'},{id:'prB',nombre:'Corralón Quilmes'});
      const pg=(id,o)=>({id,tipo:'obra',obraId:'ob1',categoria:'materiaPrima',concepto:id,cantidad:1,unitario:o.monto,ivaAplica:false,proveedorId:'prB',numeroFactura:null,fechaFactura:'2026-12-01',formaPago:'A definir',fechaPago:null,numeroOC:null,origenFondo:null,pagosRealizados:[],...o});
      state.pagos.push(
        // Pago viejo con "Transferencia" sin banco, pendiente con fecha de hoy
        pg('viejo',{concepto:'Cemento',monto:1000,fechaPago:F,formaPago:'Transferencia'}),
        // Ya pagado hoy por Galicia (sale de la caja)
        pg('pagado',{tipo:'fijo',obraId:null,categoria:'servicios',proveedorId:'prA',concepto:'Luz',monto:400,fechaPago:F,formaPago:'Transferencia Galicia',pagosRealizados:[{fecha:F,monto:400,fondo:null,formaPago:'Transferencia Galicia',aplicado:true}]}),
        // Pagado hoy desde FIMA (no se puede cambiar desde la hoja)
        pg('fima',{concepto:'Flete',proveedorId:null,monto:300,fechaPago:F,formaPago:'FIMA',origenFondo:'obras',pagosRealizados:[{fecha:F,monto:300,fondo:'obras',formaPago:'FIMA',aplicado:true}]}),
        // Pago anterior al mismo proveedor por BBVA (para la sugerencia)
        pg('anterior',{concepto:'Arena',monto:200,fechaPago:'2026-11-01',formaPago:'Transferencia BBVA',pagosRealizados:[{fecha:'2026-11-01',monto:200,fondo:null,formaPago:'Transferencia BBVA',aplicado:true}]}));
      renderAll(); showView('pagos'); setPagosFilter('viernes'); pvSetFecha(F);
    }, F);
    await esperarGuardado(A);
    let saldos=await A.textContent('#pv-saldos');
    ok(/Banco Galicia/.test(saldos)&&/Banco BBVA/.test(saldos)&&/Efectivo/.test(saldos)&&/FIMA · Obras/.test(saldos), 'cuentas: Banco Galicia, Banco BBVA, Efectivo y fondos FIMA');
    ok(/Banco sin especificar/.test(saldos), 'el pago viejo sin banco suma una cuenta "Banco sin especificar"');
    let hoja=await A.textContent('#pv-hoja');
    ok(/Banco: elegir/.test(hoja), 'el pago viejo pide elegir el banco en la hoja');
    ok(/Banco BBVA, como la última vez/.test(hoja), 'sugiere la cuenta usada la última vez con ese proveedor');
    ok(!(await A.$('#pv-hoja tr:has-text("Flete") select')), 'un pago que ya salió de FIMA no se cambia desde la hoja');
    // Elegir la cuenta desde la hoja (sugerencia)
    await A.click('#pv-hoja >> text=Banco BBVA, como la última vez');
    await esperarGuardado(A);
    let s=await dump();
    ok(s.pagos.find(p=>p.id==='viejo').formaPago==='Transferencia BBVA', 'la cuenta elegida en la hoja queda guardada en el pago');
    // Marcar pagado desde la hoja
    const caja0=await A.evaluate(()=>state.caja);
    await A.click('#pv-hoja tr:has-text("Cemento") >> text=✓ Marcar pagado');
    await esperarGuardado(A);
    const est=await A.evaluate(()=>({caja:state.caja, estado:pagoEstado(state.pagos.find(p=>p.id==='viejo'))}));
    ok(cerca(est.caja, caja0-1000)&&est.estado==='pagado', 'Marcar pagado: descuenta de la caja y queda pagado');
    s=await dump();
    const pr=s.pagos.find(p=>p.id==='viejo').pagosRealizados;
    ok(pr.length===1&&pr[0].fecha===F&&pr[0].formaPago==='Transferencia BBVA'&&pr[0].aplicado!==false, 'el pago queda registrado con fecha y banco');
    // Ya pagado: cambiar de Galicia a Efectivo no mueve plata
    const caja1=await A.evaluate(()=>state.caja);
    await A.selectOption('#pv-hoja tr:has-text("Luz") select','efectivo');
    await esperarGuardado(A);
    s=await dump();
    ok(s.pagos.find(p=>p.id==='pagado').pagosRealizados[0].formaPago==='Efectivo'&&cerca(await A.evaluate(()=>state.caja),caja1), 'un pago ya hecho cambia de cuenta sin mover plata');
    const fimaOpts=await A.$$eval('#pv-hoja tr:has-text("Luz") select option',o=>o.map(x=>x.value));
    ok(!fimaOpts.some(v=>v.startsWith('fima-')), 'a un pago ya hecho desde la caja no se le ofrece pasarlo a FIMA');
    // Saldos al final por banco
    await A.fill('#pv-saldos .pv-saldo:nth-child(2) input','5000'); // BBVA
    hoja=await A.textContent('#pv-hoja');
    ok(/5\.000,00/.test(hoja)&&/4\.000,00/.test(hoja), 'BBVA: 5.000 al iniciar − 1.000 = 4.000 al final');
    await A.evaluate(()=>imprimirPagosViernes());
    const pdf=await A.evaluate(()=>window.__impreso);
    ok(/Banco BBVA/.test(pdf)&&!/<select/.test(pdf), 'el PDF muestra la cuenta como texto, sin selectores');
    // Editar un gasto viejo sin tocar el medio no lo cambia
    await A.evaluate(()=>{ state.pagos.push({id:'viejo2',tipo:'fijo',obraId:null,categoria:'otros',concepto:'Viejo',cantidad:1,unitario:50,ivaAplica:false,monto:50,proveedorId:null,numeroFactura:null,fechaFactura:'2026-10-01',formaPago:'eCheq',fechaPago:null,numeroOC:null,origenFondo:null,pagosRealizados:[]}); openModalCompra(null,'viejo2'); });
    ok(/eCheq \(sin banco\)/.test(await A.textContent('#f-salida')), 'al editar un gasto viejo se ve su medio "eCheq (sin banco)"');
    await A.evaluate(()=>submitCompra('viejo2'));
    ok(await A.evaluate(()=>state.pagos.find(p=>p.id==='viejo2').formaPago)==='eCheq', 'guardar sin tocar el medio no lo cambia');
    // Celular
    const M=await tab(b,390);
    await M.evaluate((F)=>{ showView('pagos'); setPagosFilter('viernes'); pvSetFecha(F); },F);
    await M.waitForTimeout(300);
    const w=await M.evaluate(()=>document.documentElement.scrollWidth);
    ok(w<=392, 'a 390px la hoja con selectores no se desborda ('+w+')');
  });

  console.log('B2 — F931 y fondo de desempleo');
  await withServer(async()=>{
    const A=await tab(b);
    // Trabajador en blanco: cargas desde el formulario
    await A.evaluate(()=>{ showView('jornales'); openModalTrabajador('t1'); });
    ok(await A.isVisible('#f-trab-cs-f931'), 'Editar trabajador (mensual) muestra F931 y fondo de desempleo');
    await A.selectOption('#f-trab-tipo','dia');
    ok(!(await A.isVisible('#f-trab-cs-f931')), 'para personal por día no se muestran');
    await A.selectOption('#f-trab-tipo','mensual');
    await A.fill('#f-trab-sueldo','1000000'); await A.fill('#f-trab-cs-f931','300000'); await A.fill('#f-trab-cs-fondoDesempleo','100000');
    await A.evaluate(()=>submitTrabajador('t1'));
    await esperarGuardado(A);
    let s=await dump();
    const t1=s.trabajadores.find(t=>t.id==='t1');
    ok(t1.valores&&t1.valores.f931===300000&&t1.valores.fondoDesempleo===100000, 'quedan guardados en la planilla (configJSON)');
    // Segunda obra + días: 15 en ob1 y 5 en ob2 en noviembre; octubre sin obras
    const antes=await A.evaluate(()=>{
      const o1=getObra('ob1'); const o2=JSON.parse(JSON.stringify(o1)); o2.id='ob2'; o2.code='999'; o2.jornalesConfig={}; o2.ingresosList=[]; state.obras.push(o2);
      const r=obraPlanillaPagos(o1); return {dif:r.diferencia, gan:r.dist.gananciaNeta};
    });
    await A.evaluate(()=>{
      const semana=(lunes, obraId)=>state.jornales.push({id:newId('j'), trabajadorId:'t1', semanaInicio:lunes, dias:Array(7).fill(0).map((_,i)=>i<5?{estado:'trabajado',obraId}:{estado:'sin_obra',obraId:null})});
      semana('2026-11-02','ob1'); semana('2026-11-09','ob1'); semana('2026-11-16','ob1'); semana('2026-11-23','ob2');
      state.jornales.push({id:newId('j'), trabajadorId:'t1', semanaInicio:'2026-10-05', dias:Array(7).fill(0).map((_,i)=>i<5?{estado:'ausente',obraId:null}:{estado:'sin_obra',obraId:null})});
      renderAll();
    });
    const c=await A.evaluate(()=>({o1:obraCargasSocialesReal(getObra('ob1')), o2:obraCargasSocialesReal(getObra('ob2'))}));
    ok(cerca(c.o1.f931,225000)&&cerca(c.o1.fondoDesempleo,75000)&&cerca(c.o2.f931,75000)&&cerca(c.o2.fondoDesempleo,25000), 'se reparten por días: obra 1 = 225.000 + 75.000, obra 2 = 75.000 + 25.000');
    ok(cerca(c.o1.total+c.o2.total,400000), 'entre las dos obras suman el total del mes (400.000); octubre, sin días en obras, no se imputa');
    const mo=await A.evaluate(()=>({mo:obraManoObraReal(getObra('ob1')), jor:obraJornalesCostoReal(getObra('ob1'))+(getObra('ob1').real.manoObra||0)}));
    ok(cerca(mo.mo-mo.jor,300000), 'suman al costo real de Mano de obra de la obra');
    const desp=await A.evaluate(()=>{ const r=obraPlanillaPagos(getObra('ob1')); return {dif:r.diferencia, gan:r.dist.gananciaNeta, cargas:r.cargas.total}; });
    // La ganancia baja por las cargas Y por los sueldos de los días cargados; la diferencia (lo que queda para jornales) solo cambia por los sueldos.
    ok(cerca(desp.cargas,300000)&&antes.gan-desp.gan>=300000, 'la ganancia a repartir baja por las cargas (y los sueldos de esos días)');
    ok(cerca(desp.dif-antes.dif,(antes.gan-desp.gan)-desp.cargas), 'la Planilla aparta las cargas: la diferencia solo cambia por los jornales');
    await A.evaluate(()=>goToObra('ob1'));
    await A.waitForTimeout(300);
    const main=await A.textContent('main');
    ok(/incluye cargas sociales \(F931 \+ fondo de desempleo\)/.test(main), 'el estado de resultados de la obra muestra la línea de cargas sociales');
    ok(/Cargas sociales a apartar/.test(main)&&/225\.000,00/.test(main)&&/75\.000,00/.test(main), 'la Planilla de Pagos muestra F931 y fondo de desempleo de la obra');
    await A.evaluate(()=>imprimirPlanillaPagos('ob1'));
    ok(/Cargas sociales a apartar/.test(await A.evaluate(()=>window.__impreso)), 'también en el PDF de la Planilla');
    // Costos fijos: filas automáticas y registro
    await A.evaluate(()=>{ showView('pagos'); setPagosFilter('fijo'); state.cfDesde='2026-11'; renderCostosFijos(); });
    const fila=await A.textContent('.cf-grid tr:has-text("Automático"):has-text("F931")');
    ok(/300\.000,00/.test(fila)&&/calculado|sin registrar/.test(fila), 'Costos fijos: fila F931 con el total calculado');
    ok(/100\.000,00/.test(await A.textContent('.cf-grid tr:has-text("Automático"):has-text("Fondo de desempleo")')), 'Costos fijos: fila Fondo de desempleo');
    const caja0=await A.evaluate(()=>state.caja);
    await A.evaluate(()=>{ openModalPagoCarga('2026-11','f931'); document.getElementById('f-pc-fecha').value='2026-12-10'; submitPagoCarga('2026-11','f931'); });
    await esperarGuardado(A);
    s=await dump();
    const pg=s.pagos.find(p=>p.costoFijoId==='cargas-f931');
    ok(pg&&pg.periodo==='2026-11'&&pg.categoria==='cargasSociales'&&pg.monto===300000&&pg.formaPago==='Transferencia Galicia', 'registrar F931 crea el gasto fijo atado al mes (Galicia por defecto)');
    ok(cerca(await A.evaluate(()=>state.caja),caja0-300000), 'con fecha pasada queda pagado y descuenta la caja');
    ok(/✓ pagado/.test(await A.textContent('.cf-grid tr:has-text("Automático"):has-text("F931")')), 'la celda pasa a "✓ pagado"');
    const er=await A.evaluate(()=>estadoResultadosMes('2026-12'));
    ok(cerca(er.sueldos,300000), 'en Resultados cuenta junto con los sueldos (sueldos, jornales y cargas sociales)');
    // Quitar registro devuelve la plata
    await A.evaluate(()=>quitarPagoCarga('2026-11','f931'));
    await esperarGuardado(A);
    const cajaQ=await A.evaluate(()=>state.caja), sigue=(await dump()).pagos.some(p=>p.costoFijoId==='cargas-f931');
    ok(cerca(cajaQ,caja0)&&!sigue, `quitar el registro devuelve la plata (caja ${cajaQ} vs ${caja0}, sigue: ${sigue})`);
    // Otra pestaña lo ve igual
    const B=await tab(b);
    const cB=await B.evaluate(()=>obraCargasSocialesReal(getObra('ob1')).total);
    ok(cerca(cB,300000), 'otra pestaña calcula lo mismo');
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK');
  process.exit(fails?1:0);
})();
