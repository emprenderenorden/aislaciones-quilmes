// Lectura de facturas en PDF: en Cargar gasto (y en "Subir factura") la app
// lee el texto del PDF y completa proveedor (por CUIT), número, fechas, neto,
// IVA, percepciones y Nº de OC — sin tocar la fecha de pago. Las facturas de
// prueba se generan acá (Chromium → PDF) imitando el formato de las facturas
// reales que pasó el dueño y el formato de AFIP; no se guardan facturas
// reales en el repo (es público). Si se define FACTURAS_REALES=<carpeta>, se
// prueban también los PDF de esa carpeta (deben cerrar: neto + IVA +
// percepciones = total). Necesita `npm i -g pdfjs-dist@3.11.174` (la app lo
// carga de cdnjs; acá se sirve local).
const raizGlobal=require('child_process').execSync('npm root -g').toString().trim();
const { chromium } = require(raizGlobal+'/playwright');
const {spawn}=require('child_process');
const fs=require('fs'), os=require('os'), path=require('path');
const dump=()=>fetch('http://127.0.0.1:8770/dump').then(r=>r.json()).then(d=>d.state);
const drive=()=>fetch('http://127.0.0.1:8770/drive').then(r=>r.json());
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0; const ok=(cond,msg)=>{console.log((cond?'  ✔ ':'  ✘ ')+msg); if(!cond) fails++;};
const cerca=(a,b)=>Math.abs(a-b)<0.02;
async function withServer(fn){
  const srv=spawn('node',[__dirname+'/gas-server.js',__dirname+'/seed.json'],{env:{...process.env,PORT:'8770'}});
  await new Promise(r=>srv.stdout.once('data',r));
  try{ await fn(); } finally { srv.kill(); await sleep(200); }
}
let dialogos=[];
async function tab(b, ancho){
  const p=await b.newPage({viewport:{width:ancho||1366,height:900}});
  p.on('dialog',d=>{ dialogos.push(d.message()); d.accept(); }); p.on('pageerror',e=>{console.log('   PAGEERROR',e.message); fails++;});
  await p.route('**/pdf.js/3.11.174/pdf.min.js', r=>r.fulfill({path: raizGlobal+'/pdfjs-dist/build/pdf.min.js', contentType:'application/javascript'}));
  await p.route('**/pdf.js/3.11.174/pdf.worker.min.js', r=>r.fulfill({path: raizGlobal+'/pdfjs-dist/build/pdf.worker.min.js', contentType:'application/javascript'}));
  await p.goto('file://'+__dirname+'/nuevo.html');
  await p.waitForFunction(()=>typeof bootCompleto!=='undefined'&&bootCompleto);
  await p.waitForTimeout(300);
  return p;
}
const esperarGuardado=async p=>{ await p.waitForTimeout(1200); await p.waitForFunction(()=>!hayGuardadoPendiente,null,{timeout:15000}); await p.waitForTimeout(200); };
const ar=(n,miles=true)=>{ const [e,d]=n.toFixed(2).split('.'); return (miles?e.replace(/\B(?=(\d{3})+(?!\d))/g,'.'):e)+','+d; };
// Factura con el formato de las que pasó el dueño (dos columnas arriba, ítems, totales abajo a la derecha).
function htmlFactura(f){
  const abs=(x,y,t,st='')=>`<div style="position:absolute;left:${x}px;top:${y}px;${st}">${t}</div>`;
  let h=`<html><body style="font-family:Arial;font-size:11px;margin:0;"><div style="position:relative;width:780px;height:1050px;">`;
  h+=abs(380,20,f.letra,'font-size:30px;font-weight:bold')+abs(640,20,f.titulo||'FACTURA','font-size:16px')+abs(660,42,'Original')+abs(375,58,'Cod. '+f.cod);
  h+=abs(560,90,'Nº: '+f.numero)+abs(20,112,f.emisor,'font-weight:bold;font-size:13px')+abs(580,112,'Fecha: '+f.fecha)+abs(560,130,'Vencimiento: '+f.venc);
  h+=abs(20,150,'CALLE FALSA 123')+abs(20,166,'AVELLANEDA, Buenos Aires')+abs(580,166,'CUIT: '+f.cuit)+abs(20,182,'Tel.: 11-4000-0000')+abs(540,182,'Ingresos brutos: 902-000000-1')+abs(20,198,'Responsable Inscripto')+abs(540,198,'Inicio de actividades: 01/01/2015');
  h+=abs(20,240,'Razón social: AISLACIONES QUILMES S.R.L.')+abs(20,256,'Domicilio: FITTE MARCELO J. DR. 1755 10 A - CP 1428.')+abs(20,272,'Ubicación: Ciudad de Buenos Aires')+abs(400,272,'CUIT: 30717689522')+abs(20,288,'Condición de venta: Contado')+abs(400,288,'Condición de IVA: Responsable Inscripto');
  h+=abs(20,330,'Cantidad')+abs(90,330,'Código')+abs(260,330,'Descripción')+abs(470,330,'Precio unitario')+abs(580,330,'IVA')+abs(630,330,'Bonif.')+abs(700,330,'Importe');
  f.items.forEach((it,i)=>{ const y=350+i*18; h+=abs(25,y,it.cant)+abs(90,y,it.cod)+abs(200,y,it.desc)+abs(470,y,ar(it.precio))+abs(570,y,(f.ivaItem||'21,00')+' %')+abs(630,y,'0,00 %')+abs(690,y,ar(it.importe)); });
  let y=600; h+=abs(480,y,'Importe Neto Gravado: $'+ar(f.neto));
  h+=abs(20,y+16,'Son Pesos UN MONTO CUALQUIERA');
  (f.ivas||[]).forEach(([a,m])=>{ y+=20; h+=abs(560,y,`IVA ${a}%: $`+ar(m)); });
  if(f.obs) h+=abs(20,y+20,f.obs);
  (f.percep||[]).forEach(([t,m])=>{ y+=20; h+=abs(420,y,t+': $'+ar(m)); });
  h+=abs(60,900,'CAE: 86520475703424')+abs(60,916,'Vencimiento CAE: 08/01/2027')+abs(300,916,'Pag: 1 de 1')+abs(560,916,'Importe Total: $'+ar(f.total),'font-weight:bold');
  return h+'</div></body></html>';
}
// Factura con el formato del "Comprobante en línea" de AFIP.
function htmlAfip(f){
  return `<html><body style="font-family:Arial;font-size:11px;">
  <table style="width:100%"><tr><td style="width:45%"><b>${f.emisor}</b><br>Razón Social: ${f.emisor}<br>Domicilio Comercial: Av. Siempreviva 742<br>Condición frente al IVA: IVA Responsable Inscripto</td>
  <td style="width:10%;text-align:center;font-size:28px">A<br><span style="font-size:10px">COD. 01</span></td>
  <td><b>FACTURA</b><br>Punto de Venta: 00003 &nbsp;&nbsp; Comp. Nro: 00000123<br>Fecha de Emisión: 10/12/2026<br>CUIT: ${f.cuit}<br>Ingresos Brutos: 123456<br>Fecha de Inicio de Actividades: 01/03/2010</td></tr></table>
  <p>Período Facturado Desde: 01/12/2026 Hasta: 31/12/2026 &nbsp; Fecha de Vto. para el pago: 20/12/2026</p>
  <p>CUIT: 30717689522 &nbsp;&nbsp; Apellido y Nombre / Razón Social: AISLACIONES QUILMES S.R.L.<br>Condición frente al IVA: IVA Responsable Inscripto &nbsp; Condición de venta: Cuenta Corriente</p>
  <table style="width:100%"><tr><td>Código</td><td>Producto / Servicio</td><td>Cantidad</td><td>U. Medida</td><td>Precio Unit.</td><td>% Bonif</td><td>Subtotal</td><td>Alicuota IVA</td><td>Subtotal c/IVA</td></tr>
  <tr><td>1</td><td>Alquiler de andamios diciembre</td><td>1,00</td><td>unidades</td><td>1000,00</td><td>0,00</td><td>1000,00</td><td>21%</td><td>1210,00</td></tr></table>
  <p>Otros tributos</p><table><tr><td>Descripción</td><td>Detalle</td><td>Alíc. %</td><td>Importe</td></tr><tr><td>Per./Ret. de Ingresos Brutos</td><td>ARBA</td><td>3,00</td><td>30,00</td></tr></table>
  <p style="text-align:right">Importe Neto Gravado: $ 1000,00<br>IVA 27%: $ 0,00<br>IVA 21%: $ 210,00<br>IVA 10.5%: $ 0,00<br>Importe Otros Tributos: $ 30,00<br>Importe Total: $ 1240,00</p>
  <p>CAE Nº: 12345678901234 Fecha de Vto. de CAE: 20/12/2026</p></body></html>`;
}
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'fact-'));
async function pdfDe(b, nombre, html){
  const p=await b.newPage(); await p.setContent(html); const f=path.join(DIR,nombre); await p.pdf({path:f, width:'800px', height:'1100px'}); await p.close(); return f;
}
const leer=async(p,f)=>{ await p.setInputFiles('#f-fact-file', f); await p.waitForFunction(()=>{ const w=document.getElementById('fact-leida-wrap'); return w && w.textContent && !/Leyendo/.test(w.textContent); },null,{timeout:20000}); };
const val=(p,id)=>p.evaluate(id=>{ const e=document.getElementById(id); return e.type==='checkbox'?e.checked:e.value; },id);
(async()=>{
  const b=await chromium.launch();
  const LIT={letra:'A',cod:'01',numero:'0004-00010298',fecha:'29/12/2026',venc:'29/12/2026',emisor:'ALUMINIOS DEL SUR SOCIEDAD ANONIMA',cuit:'30714723185',items:[{cant:'79,2',cod:'CHL1X2X0.8',desc:'18 CHAPAS',precio:9599,importe:760240.80}],neto:760240.80,ivas:[['21',159650.57]],obs:'oc 0082',percep:[['Percepción IIBB Buenos Aires 2,5%',19006.02]],total:938897.39};
  const SAIG={letra:'A',cod:'01',numero:'0002-00006415',fecha:'29/12/2026',venc:'28/01/2027',emisor:'AISLANTES DEL PLATA S.R.L.',cuit:'30714873365',items:[{cant:'9',cod:'LM2-C-R-40MM',desc:'COLCHONETAS DE LANA DE ROCA 40mm',precio:111431.15,importe:1002880.35}],neto:1002880.35,ivas:[['21',210604.87]],obs:'*Nota: OC:0086./Forma de pago:30 días FF.',total:1213485.22};
  const fLit=await pdfDe(b,'lit.pdf',htmlFactura(LIT));
  const fSaig=await pdfDe(b,'saig.pdf',htmlFactura(SAIG));
  const fLit2=await pdfDe(b,'lit2.pdf',htmlFactura({...LIT,numero:'0004-00010400',obs:'',items:[{cant:'10',cod:'X',desc:'PERFILES',precio:10000,importe:100000}],neto:100000,ivas:[['21',21000]],percep:[['Percepción IIBB Buenos Aires 2,5%',2500]],total:123500}));
  const fB=await pdfDe(b,'b.pdf',htmlFactura({...SAIG,letra:'B',cod:'06',numero:'0001-00000777',emisor:'FERRETERIA EL TORNILLO S.A.',cuit:'30711111118',items:[{cant:'1',cod:'T1',desc:'TORNILLOS',precio:12100,importe:12100}],neto:12100,ivas:[],obs:'',total:12100}));
  const f105=await pdfDe(b,'105.pdf',htmlFactura({...SAIG,numero:'0002-00009999',ivaItem:'10,50',items:[{cant:'1',cod:'M',desc:'MAQUINA',precio:100000,importe:100000}],neto:100000,ivas:[['10,5',10500]],obs:'',total:110500}));
  const fNC=await pdfDe(b,'nc.pdf',htmlFactura({...SAIG,titulo:'NOTA DE CREDITO',cod:'03',numero:'0002-00000050',obs:'',items:[{cant:'1',cod:'D',desc:'DEVOLUCION',precio:1000,importe:1000}],neto:1000,ivas:[['21',210]],total:1210}));
  const fMal=await pdfDe(b,'mal.pdf',htmlFactura({...SAIG,numero:'0002-00007000',obs:'',total:1300000}));
  const fAfip=await pdfDe(b,'afip.pdf',htmlAfip({emisor:'ANDAMIOS NORTE SRL',cuit:'30722222227'}));
  const fScan=await pdfDe(b,'scan.pdf','<html><body><div style="width:300px;height:200px;background:#999"></div></body></html>');
  const fFoto=path.join(DIR,'foto.png'); fs.writeFileSync(fFoto, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64'));

  await withServer(async()=>{
    const A=await tab(b);
    const caja0=await A.evaluate(()=>state.caja);

    console.log('L1 — Factura A con percepción de IIBB (proveedor nuevo)');
    await A.evaluate(()=>openModalCompra('ob1'));
    ok(await A.evaluate(()=>/Cargar desde factura/.test(modalEl.textContent)), 'el formulario tiene "Cargar desde factura (PDF)"');
    await leer(A,fLit);
    ok(await val(A,'f-factura')==='0004-00010298', 'número de factura');
    ok(await val(A,'f-fecha-factura')==='2026-12-29', 'fecha de factura');
    ok(+await val(A,'f-unitario')===760240.8 && +await val(A,'f-cantidad')===1 && await val(A,'f-iva')===true, 'importe sin IVA = neto gravado, con IVA 21%');
    ok(+await val(A,'f-percep-iibb')===19006.02 && +await val(A,'f-percep-iva')===0, 'percepción de IIBB');
    ok(await val(A,'f-proveedor')==='__nuevo__' && await val(A,'f-proveedor-nuevo')==='ALUMINIOS DEL SUR SOCIEDAD ANONIMA' && await val(A,'f-proveedor-nuevo-cuit')==='30714723185', 'propone el proveedor nuevo con nombre y CUIT');
    ok(await val(A,'f-concepto')==='18 CHAPAS', 'el detalle sale de la descripción');
    ok(await val(A,'f-numero-oc')==='OC-0082', 'Nº de OC de la observación ("oc 0082")');
    ok(await val(A,'f-sinfecha')===true, 'no carga fecha de pago (vence hoy: no se marca pagado)');
    let txt=await A.textContent('#fact-leida-wrap');
    ok(/✓ Cierra/.test(txt) && /938\.897,39/.test(txt) && /Vence/.test(txt), 'el cuadro muestra que cierra con el total y el vencimiento');
    ok(/938\.897,39/.test(await A.textContent('#compra-preview')), 'el monto del gasto es el total de la factura');
    await A.evaluate(()=>submitCompra());
    await A.waitForFunction(()=>state.pagos.some(p=>p.numeroFactura==='0004-00010298' && p.facturaUrl),null,{timeout:10000});
    let r=await A.evaluate(()=>{ const p=state.pagos.find(p=>p.numeroFactura==='0004-00010298'); const pr=getProveedor(p.proveedorId); return {monto:p.monto, est:pagoEstado(p), pr, caja:state.caja}; });
    ok(cerca(r.monto,938897.39) && r.pr && r.pr.cuit==='30714723185', 'gasto por el total, con el proveedor nuevo y su CUIT');
    ok(r.est==='sin_fecha' && cerca(r.caja,caja0), 'queda sin fecha de pago y no mueve caja');
    let d=await drive(); ok(d.archivos.some(f=>f.carpeta==='raiz/748' && f.nombre==='lit.pdf'), 'el PDF queda adjunto en la carpeta de la obra');

    console.log('L2 — Mismo proveedor: se encuentra por CUIT; factura repetida');
    await A.evaluate(()=>openModalCompra('ob1'));
    await leer(A,fLit2);
    ok(await A.evaluate(()=>getProveedor(document.getElementById('f-proveedor').value)?.cuit==='30714723185'), 'elige el proveedor existente por CUIT');
    ok(/encontrado por CUIT/.test(await A.textContent('#fact-leida-wrap')), 'lo dice en el cuadro');
    await A.evaluate(()=>closeModal());
    await A.evaluate(()=>openModalCompra('ob1'));
    await leer(A,fLit);
    ok(/ya está cargada/.test(await A.textContent('#fact-leida-wrap')), 'avisa que la factura ya está cargada');
    dialogos=[]; await A.evaluate(()=>submitCompra());
    ok(dialogos.some(m=>/ya está cargada/.test(m)), 'al guardar pide confirmación por la factura repetida');
    // se aceptó: se deshace la carga doble para seguir
    await A.evaluate(()=>{ const ps=state.pagos.filter(p=>p.numeroFactura==='0004-00010298'); state.pagos=state.pagos.filter(p=>p!==ps[1]); recomputeObraReal(getObra('ob1')); renderAll(); });

    console.log('L3 — Factura de una OC ya comprada: se adjunta a su gasto');
    await A.evaluate(()=>{ const pid=newId('p'); state.pagos.push({id:pid,tipo:'obra',obraId:'ob1',categoria:'materiaPrima',concepto:'OC-0086 — Colchonetas',cantidad:1,unitario:1002880.35,ivaAplica:true,monto:1213485.22,proveedorId:null,numeroFactura:null,fechaFactura:today(),formaPago:'A definir',fechaPago:null,pagosRealizados:[]}); state.ordenesCompra.push({id:'oc86',numero:'OC-0086',fecha:today(),tipo:'obra',obraId:'ob1',categoria:'materiaPrima',items:[],monto:1213485.22,estado:'comprada',pagoId:pid,pagoIds:[]}); renderAll(); });
    const n0=await A.evaluate(()=>state.pagos.length);
    await A.evaluate(()=>openModalCompra(null,null,'obra'));
    await leer(A,fSaig);
    txt=await A.textContent('#fact-leida-wrap');
    ok(/OC-0086/.test(txt) && /ya está comprada/.test(txt), 'avisa que es de la OC-0086 ya comprada');
    await A.click('text=Adjuntar la factura a ese gasto');
    await A.waitForFunction(()=>{ const p=state.pagos.find(p=>p.id===state.ordenesCompra.find(o=>o.id==='oc86').pagoId); return p.facturaUrl; },null,{timeout:10000});
    r=await A.evaluate(()=>{ const p=state.pagos.find(p=>p.id===state.ordenesCompra.find(o=>o.id==='oc86').pagoId); return {p, n:state.pagos.length, pr:getProveedor(p.proveedorId)}; });
    ok(r.n===n0, 'no crea un gasto nuevo');
    ok(r.p.numeroFactura==='0002-00006415' && r.p.fechaFactura==='2026-12-29' && cerca(r.p.monto,1213485.22), 'completa número y fecha del gasto de la OC, sin tocar el monto');

    console.log('L4 — OC sin comprar');
    await A.evaluate(()=>{ state.ordenesCompra.push({id:'oc90',numero:'OC-0090',fecha:today(),tipo:'obra',obraId:'ob1',categoria:'materiaPrima',items:[],monto:1,estado:'autorizada',pagoId:null,pagoIds:[]}); });
    const fOc90=await pdfDe(b,'oc90.pdf',htmlFactura({...SAIG,numero:'0002-00008000',obs:'OC:0090'}));
    await A.evaluate(()=>openModalCompra('ob1')); await leer(A,fOc90);
    ok(/todavía no está marcada como comprada/.test(await A.textContent('#fact-leida-wrap')), 'avisa que conviene marcar la OC como comprada');
    await A.evaluate(()=>closeModal());

    console.log('L5 — Factura B');
    await A.evaluate(()=>openModalCompra(null,null,'variable')); await leer(A,fB);
    ok(+await val(A,'f-unitario')===12100 && await val(A,'f-iva')===false, 'se carga el total, sin IVA');
    ok(/Factura B/.test(await A.textContent('#fact-leida-wrap')), 'aclara que es factura B');
    await A.evaluate(()=>closeModal());

    console.log('L6 — IVA 10,5%, nota de crédito, importes que no cierran');
    await A.evaluate(()=>openModalCompra('ob1')); await leer(A,f105);
    ok(/IVA 10,5%/.test(await A.textContent('#fact-leida-wrap')) && await A.evaluate(()=>!!document.querySelector('#fact-leida-wrap .fact-mal')), 'IVA 10,5% marcado en rojo');
    dialogos=[]; await A.evaluate(()=>submitCompra());
    ok(dialogos.some(m=>/total de la factura es/.test(m)), 'al guardar avisa que el gasto no da el total de la factura');
    await A.evaluate(()=>{ const p=state.pagos.find(p=>p.numeroFactura==='0002-00009999'); if(p){ state.pagos=state.pagos.filter(x=>x!==p); recomputeObraReal(getObra('ob1')); renderAll(); } });
    await A.evaluate(()=>openModalCompra('ob1')); await leer(A,fNC);
    ok(/nota de crédito/.test(await A.textContent('#fact-leida-wrap')), 'nota de crédito marcada');
    await A.evaluate(()=>closeModal());
    await A.evaluate(()=>openModalCompra('ob1')); await leer(A,fMal);
    ok(/no cierran/.test(await A.textContent('#fact-leida-wrap')), 'importes que no cierran con el total, en rojo');
    await A.evaluate(()=>closeModal());

    console.log('L7 — Formato AFIP (comprobante en línea)');
    await A.evaluate(()=>openModalCompra(null,null,'variable')); await leer(A,fAfip);
    ok(await val(A,'f-factura')==='0003-00000123' && await val(A,'f-fecha-factura')==='2026-12-10', 'número (punto de venta + comprobante) y fecha de emisión');
    ok(+await val(A,'f-unitario')===1000 && +await val(A,'f-percep-iibb')===30 && await val(A,'f-iva')===true, 'neto, IVA 21% (ignora los IVA en $0) y percepción de IIBB de "Otros tributos"');
    ok(await val(A,'f-proveedor-nuevo')==='ANDAMIOS NORTE SRL' && await val(A,'f-proveedor-nuevo-cuit')==='30722222227', 'razón social y CUIT del emisor (no los de la empresa)');
    ok(/✓ Cierra/.test(await A.textContent('#fact-leida-wrap')), 'cierra con el total');
    await A.evaluate(()=>closeModal());

    console.log('L8 — Escaneo y foto');
    await A.evaluate(()=>openModalCompra('ob1')); await leer(A,fScan);
    ok(/no tiene texto/.test(await A.textContent('#fact-leida-wrap')), 'un PDF sin texto: avisa que se carga a mano');
    await A.setInputFiles('#f-fact-file', fFoto); await A.waitForTimeout(200);
    ok(/no se leen/.test(await A.textContent('#fact-leida-wrap')), 'una foto: se adjunta, pero no se lee');
    await A.evaluate(()=>closeModal());

    console.log('L9 — "Subir factura" en un gasto ya cargado');
    await A.evaluate(()=>{ state.pagos.push({id:'pv1',tipo:'variable',categoria:'otros',concepto:'Chapas',cantidad:1,unitario:100000,ivaAplica:true,percepcionIibb:2500,monto:123500,proveedorId:null,numeroFactura:null,fechaFactura:'2026-12-01',formaPago:'A definir',fechaPago:null,pagosRealizados:[]}); renderAll(); openModalSubirFactura('pv1'); });
    await leer(A,fLit2);
    txt=await A.textContent('#fact-leida-wrap');
    ok(/se completa en el gasto: número de factura, fecha de factura, proveedor \(ALUMINIOS/.test(txt) && /coincide con el del gasto/.test(txt), 'dice qué completa y que el total coincide');
    await A.evaluate(()=>submitSubirFactura('pv1'));
    await A.waitForFunction(()=>!!state.pagos.find(p=>p.id==='pv1').facturaUrl,null,{timeout:10000});
    r=await A.evaluate(()=>{ const p=state.pagos.find(p=>p.id==='pv1'); return {p, pr:getProveedor(p.proveedorId)}; });
    ok(r.p.numeroFactura==='0004-00010400' && r.p.fechaFactura==='2026-12-29' && r.pr && r.pr.cuit==='30714723185' && r.p.monto===123500, 'completa número, fecha y proveedor sin tocar el monto');
    await A.evaluate(()=>{ state.pagos.push({id:'pv2',tipo:'variable',categoria:'otros',concepto:'Otra',cantidad:1,unitario:1,ivaAplica:false,monto:5000,proveedorId:null,numeroFactura:'X-1',fechaFactura:'2026-12-01',formaPago:'A definir',fechaPago:null,pagosRealizados:[]}); openModalSubirFactura('pv2'); });
    await leer(A,fB);
    ok(/no coincide con el del gasto/.test(await A.textContent('#fact-leida-wrap')), 'avisa si el total no coincide con el gasto');
    await A.evaluate(()=>closeModal());

    console.log('L9b — Gasto con la factura ya adjunta, sin número ("Completar Nº")');
    const fAfipC=await pdfDe(b,'20444553414_011_00001_00000011.pdf',htmlAfip({emisor:'PERSONA DE PRUEBA',cuit:'20111111112'}));
    await A.evaluate(()=>{ state.pagos.push({id:'pc1',tipo:'fijo',categoria:'sueldos',concepto:'Sueldo con PDF',cantidad:1,unitario:1240,ivaAplica:false,monto:1240,proveedorId:null,numeroFactura:null,fechaFactura:'2026-12-30',formaPago:'A definir',fechaPago:null,facturaUrl:'https://drive.example/x',pagosRealizados:[]}); setPagosFilter('historial'); renderAll(); });
    ok(await A.evaluate(()=>/Completar Nº/.test([...document.querySelectorAll('#view-pagos tr')].find(r=>/Sueldo con PDF/.test(r.textContent))?.textContent||'')), 'el gasto con factura adjunta y sin número muestra "Completar Nº"');
    const archivosAntes=(await drive()).archivos?.length ?? JSON.stringify(await drive()).length;
    await A.evaluate(()=>openModalSubirFactura('pc1',true));
    ok(/Completar con la factura/.test(await A.textContent('#modal-content h3')), 'abre "Completar con la factura"');
    await leer(A,fAfipC);
    await A.evaluate(()=>submitSubirFactura('pc1',true));
    r=await A.evaluate(()=>state.pagos.find(p=>p.id==='pc1'));
    ok(r.numeroFactura==='0003-00000123' && r.facturaUrl==='https://drive.example/x', 'completa el número leído del PDF y deja el mismo archivo adjunto');
    await A.waitForTimeout(800);
    const archivosDespues=(await drive()).archivos?.length ?? JSON.stringify(await drive()).length;
    ok(archivosAntes===archivosDespues, 'no vuelve a subir el archivo a Drive');
    ok(await A.evaluate(()=>!/Completar Nº/.test([...document.querySelectorAll('#view-pagos tr')].find(r=>/Sueldo con PDF/.test(r.textContent))?.textContent||'')), 'ya con número, desaparece "Completar Nº"');
    // Escaneo con el nombre de archivo de AFIP: el número sale del nombre
    const fScanAfip=path.join(DIR,'20444553414_011_00001_00000011.pdf'); fs.copyFileSync(fScan,fScanAfip);
    await A.evaluate(()=>openModalCompra('ob1')); await leer(A,fScanAfip);
    ok(/nombre del archivo/.test(await A.textContent('#fact-leida-wrap')) && await A.inputValue('#f-factura')==='0001-00000011', 'un escaneo con el nombre de AFIP completa el número desde el nombre (0001-00000011)');
    await A.evaluate(()=>closeModal());

    console.log('L10 — Guardado, otra pestaña y celular');
    await esperarGuardado(A);
    const s=await dump();
    ok(s.proveedores.some(p=>p.cuit==='30714723185') && s.pagos.some(p=>p.numeroFactura==='0004-00010298' && p.facturaUrl), 'proveedor con CUIT y gasto con número y factura en la planilla');
    const B=await tab(b);
    ok(await B.evaluate(()=>state.pagos.some(p=>p.numeroFactura==='0002-00006415')), 'otra pestaña lo ve');
    const M=await tab(b,390);
    await M.evaluate(()=>openModalCompra('ob1')); await leer(M,fLit);
    const w=await M.evaluate(()=>{ const m=document.getElementById('modal-content'); return {doc:document.documentElement.scrollWidth, m:m.scrollWidth-m.clientWidth}; });
    ok(w.doc<=390 && w.m<=1, 'a 390px el cuadro entra sin desbordar');

    if(process.env.FACTURAS_REALES){
      console.log('L11 — Facturas reales de '+process.env.FACTURAS_REALES);
      for(const f of fs.readdirSync(process.env.FACTURAS_REALES).filter(f=>/\.pdf$/i.test(f) && !/presupuesto/i.test(f))){
        await A.evaluate(()=>openModalCompra('ob1')); await leer(A,path.join(process.env.FACTURAS_REALES,f));
        const t=await A.textContent('#fact-leida-wrap');
        ok(/✓ Cierra/.test(t) && await val(A,'f-factura') && await val(A,'f-proveedor'), f+': '+t.replace(/\s+/g,' ').slice(0,160));
        await A.evaluate(()=>closeModal());
      }
    }
  });
  await b.close();
  console.log(fails? `\n${fails} FALLA(S)` : '\nTODO OK');
  process.exit(fails?1:0);
})();
