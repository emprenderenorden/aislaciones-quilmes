// Pruebas de "Pagos del viernes" (Pagos → hoja del día de pagos): solo
// entran los pagos con fecha de ese día, agrupados por tipo y proveedor,
// saldos iniciales a mano (no se guardan) y saldo al final del día. Mismo
// esquema que iva-tests.js (app real contra el backend real simulado).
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
  const F='2027-01-08';
  console.log('V1 — Pagos del viernes');
  await withServer(async()=>{
    const A=await tab(b);
    await A.evaluate((F)=>{
      state.proveedores.push({id:'prA',nombre:'Edenor'},{id:'prB',nombre:'Corralón Quilmes'});
      const pg=(id,o)=>({id,tipo:'obra',obraId:'ob1',categoria:'materiaPrima',concepto:id,cantidad:1,unitario:o.monto,ivaAplica:false,proveedorId:'prB',numeroFactura:null,fechaFactura:'2026-12-01',formaPago:'Transferencia Galicia',fechaPago:null,numeroOC:null,origenFondo:null,pagosRealizados:[],...o});
      state.pagos.push(
        pg('luz',{tipo:'fijo',obraId:null,categoria:'servicios',proveedorId:'prA',concepto:'Luz galpón',monto:1000,fechaPago:F}),
        pg('perfiles',{concepto:'Perfiles',monto:500,fechaPago:F,formaPago:'Efectivo',numeroFactura:'0001-1',pagosRealizados:[{fecha:F,monto:500,fondo:null,formaPago:'Efectivo',aplicado:false}]}),
        pg('flete',{concepto:'Flete',monto:300,fechaPago:F,formaPago:'FIMA',origenFondo:'obras'}),
        pg('sinfecha',{concepto:'Sin fecha',monto:7000}),
        pg('jueves',{concepto:'Del jueves',monto:8000,fechaPago:'2027-01-07'}),
        pg('vencido',{concepto:'Vencido',monto:9000,fechaPago:'2026-12-01'}));
      state.ordenesCompra.push({id:'oc1',numero:77,fecha:'2026-12-10',tipo:'obra',obraId:'ob1',obraIds:['ob1'],items:[{producto:'Placas',cantidad:1,unitario:2000}],monto:2000,proveedorId:'prB',estado:'autorizada',pagoIds:[]});
      renderAll(); showView('pagos'); setPagosFilter('viernes'); pvSetFecha(F);
    }, F);
    await esperarGuardado(A);
    let txt=await A.textContent('#pv-hoja');
    ok(/Luz galpón/.test(txt)&&/Perfiles/.test(txt)&&/Flete/.test(txt), 'entran los 3 pagos con fecha de ese viernes (pendiente, programado y FIMA)');
    ok(!/Sin fecha|Del jueves|Vencido|Placas/.test(txt), 'no entran los sin fecha, los de otro día, los vencidos ni las OC sin tildar');
    ok(/Costos fijos/.test(txt)&&/Pagos de obra/.test(txt)&&/\(2 pagos\)/.test(txt), 'dividido en costos fijos y pagos de obra, proveedor repetido agrupado');
    ok(/1\.800,00/.test(txt), 'total a pagar 1.800');
    // Saldos a mano
    await A.fill('#pv-saldos .pv-saldo:nth-child(1) input','10000');
    txt=await A.textContent('#pv-hoja');
    ok(/10\.000,00/.test(txt)&&/9\.000,00/.test(txt), 'banco: 10.000 al iniciar − 1.000 = 9.000 al final');
    const lineas=await A.$$eval('#pv-hoja .pv-linea',e=>e.length);
    ok(lineas>=4, 'saldos vacíos salen como línea para completar ('+lineas+')');
    ok(await A.$$eval('#pv-saldos .pv-saldo.libre',e=>e.length)===1, 'hay una sola cuenta libre');
    await A.fill('#pv-libre-nombre','Mercado Pago'); await A.fill('#pv-saldos .pv-saldo.libre input.mono-in','2500');
    await A.dispatchEvent('#pv-saldos .pv-saldo.libre input.mono-in','change');
    txt=await A.textContent('#pv-hoja');
    ok(/Mercado Pago/.test(txt) && /2\.500,00/.test(txt), 'la cuenta libre sale en la hoja con su nombre y saldo');
    // Una edición de otro dato no borra lo tipeado
    await A.evaluate(()=>renderAll());
    ok(await A.inputValue('#pv-saldos .pv-saldo:nth-child(1) input')==='10000', 'el saldo cargado se mantiene al refrescarse la pantalla');
    // Editar un pago y ponerle la fecha del viernes → aparece
    await A.evaluate((F)=>{ openModalCompra(null,'jueves'); document.getElementById('f-fechapago').value=F; submitCompra('jueves'); setPagosFilter('historial'); setPagosFilter('viernes'); },F);
    await esperarGuardado(A);
    txt=await A.textContent('#pv-hoja');
    ok(/Del jueves/.test(txt)&&/9\.800,00/.test(txt), 'un pago editado con fecha de ese viernes aparece al volver a abrir (total 9.800)');
    // Ya no hay OC sin comprar opcionales
    txt=await A.textContent('#view-pagos');
    ok(await A.$$eval('#pv-ocs',e=>e.length)===0 && !/OC sin comprar|Placas/.test(txt), 'no hay sección de OC sin comprar (opcional)');
    // El saldo se guarda al salir del campo, por fecha
    await A.dispatchEvent('#pv-saldos .pv-saldo:nth-child(1) input','change');
    await esperarGuardado(A);
    await A.evaluate(()=>pvSetFecha('2027-01-15'));
    ok(await A.inputValue('#pv-saldos .pv-saldo:nth-child(1) input')==='', 'otra fecha arranca con los saldos vacíos');
    await A.evaluate((F)=>pvSetFecha(F),F);
    ok(await A.inputValue('#pv-saldos .pv-saldo:nth-child(1) input')==='10000', 'al volver a la fecha, recuerda el saldo cargado');
    // PDF
    await A.evaluate(()=>{ state.datosEmpresa.nombre='Aislaciones de prueba SA'; state.datosEmpresa.cuit='30-11111111-1'; imprimirPagosViernes(); });
    const pdf=await A.evaluate(()=>window.__impreso);
    ok(!/Aislaciones de prueba SA|30-11111111-1/.test(pdf), 'el PDF no lleva los datos de la empresa (solo el logo)');
    ok(/viernes 8 de enero de 2027/.test(pdf)&&/Saldos al iniciar el día/.test(pdf)&&/Saldos al final del día/.test(pdf)&&/Tesorería/.test(pdf)&&!/Sin fecha<|Vencido/.test(pdf), 'PDF de un solo día con saldos, pagos y firmas');
    // Los saldos quedan en la planilla (datos de la empresa), por fecha
    const st=await dump();
    ok(+(((st.datosEmpresa||{}).saldosViernes||{})[F]||{})['banco-galicia']===10000, 'el saldo al iniciar quedó guardado en la planilla para esa fecha');
    ok((st.pagos||[]).find(p=>p.id==='jueves')?.fechaPago===F, 'la fecha editada quedó guardada');
    // Otra pestaña (recarga) también lo ve
    const B=await tab(b);
    await B.evaluate((F)=>{ showView('pagos'); setPagosFilter('viernes'); pvSetFecha(F); },F);
    ok(/Del jueves/.test(await B.textContent('#pv-hoja')), 'al recargar la app, el pago editado sigue apareciendo ese viernes');
    ok(await B.inputValue('#pv-saldos .pv-saldo:nth-child(1) input')==='10000', 'otra pestaña (otra persona) ve el saldo guardado');
    ok(await B.inputValue('#pv-libre-nombre')==='Mercado Pago' && await B.inputValue('#pv-saldos .pv-saldo.libre input.mono-in')==='2500', 'y también la cuenta libre con su nombre');
    // Celular
    await A.setViewportSize({width:390,height:800});
    await A.waitForTimeout(300);
    ok(!(await A.evaluate(()=>document.documentElement.scrollWidth>innerWidth)), 'a 390px no se desborda la página');
    if(process.env.SHOT_DIR){ await A.setViewportSize({width:1366,height:900}); await A.screenshot({path:process.env.SHOT_DIR+'/viernes.png',fullPage:true}); }
  });
  await b.close();
  console.log(fails?`\n${fails} FALLAS`:'\nTODO OK');
  process.exit(fails?1:0);
})();
