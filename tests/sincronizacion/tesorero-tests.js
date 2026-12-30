// Pruebas de la reorganización de Pagos pensada para quien paga: pestañas
// A pagar · Pagos del viernes · Historial · Costos fijos · Proveedores, filtro
// por tipo de gasto, "Pasar al viernes", "Pagar" con un solo selector "Sale
// de" y el formulario corto de "Cargar gasto". Mismo esquema que las demás
// suites (app real contra el backend real simulado).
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
  console.log('P1 — Pagos para el tesorero');
  await withServer(async()=>{
    const A=await tab(b);
    const {hoy, viernes}=await A.evaluate(()=>({hoy:today(), viernes:pvViernesPorDefecto()}));
    const lejos=await A.evaluate(()=>{ const d=new Date(pvViernesPorDefecto()+'T12:00'); d.setDate(d.getDate()+14); return d.toISOString().slice(0,10); });
    await A.evaluate(({hoy, viernes, lejos})=>{
      state.proveedores.push({id:'prA',nombre:'Edenor'},{id:'prB',nombre:'Corralón Quilmes'});
      const pg=(id,o)=>({id,tipo:'obra',obraId:'ob1',categoria:'materiaPrima',concepto:id,cantidad:1,unitario:o.monto,ivaAplica:false,proveedorId:'prB',numeroFactura:null,fechaFactura:'2026-11-01',formaPago:'A definir',fechaPago:null,numeroOC:null,origenFondo:null,pagosRealizados:[],...o});
      state.pagos.push(
        pg('Vencido',{monto:100,fechaPago:'2026-11-15'}),
        pg('EsteViernes',{tipo:'fijo',obraId:null,categoria:'servicios',proveedorId:'prA',monto:200,fechaPago:viernes,formaPago:'Transferencia Galicia',pagosRealizados:viernes>hoy?[{fecha:viernes,monto:200,fondo:null,formaPago:'Transferencia Galicia',aplicado:false}]:[]}),
        pg('Proximo',{tipo:'variable',obraId:null,categoria:'herramientas',monto:300,fechaPago:lejos,pagosRealizados:[{fecha:lejos,monto:300,fondo:null,formaPago:'A definir',aplicado:false}]}),
        pg('SinFecha',{monto:400}),
        pg('YaPagado',{monto:500,fechaPago:'2026-11-10',pagosRealizados:[{fecha:'2026-11-10',monto:500,fondo:null,formaPago:'Efectivo',aplicado:true}]}));
      renderAll(); showView('pagos');
    }, {hoy, viernes, lejos});
    const tabs=await A.$$eval('#view-pagos .filter-tabs .filter-tab',t=>t.map(x=>x.textContent.trim()));
    ok(tabs.join('|')==='A pagar|Pagos del viernes|Historial|Costos fijos|Proveedores', 'pestañas: '+tabs.join(' · '));
    ok(await A.evaluate(()=>state.pagosFilter)==='apagar' && await A.isVisible('#pagos-apagar'), 'Pagos abre en "A pagar"');
    let txt=await A.textContent('#pagos-apagar');
    const orden=await A.evaluate(()=>[...document.querySelectorAll('#pagos-apagar tbody tr')].map(r=>r.querySelector('.sub').textContent));
    const esperado=await A.evaluate(()=>state.pagos.filter(p=>pagoSaldoAPagar(p)>0).map(p=>p.concepto).reverse());
    ok(await A.$$eval('#pagos-apagar table',t=>t.length)===1 && JSON.stringify(orden)===JSON.stringify(esperado), 'una sola tabla, lo último cargado arriba ('+orden.join(', ')+')');
    const tags=await A.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#pagos-apagar tbody tr')].map(r=>[r.querySelector('.sub').textContent, (r.querySelector('.apagar-tag')||{}).textContent||''])));
    ok(tags.Vencido==='Vencido' && tags.EsteViernes==='Este viernes' && !tags.Proximo && !tags.SinFecha, 'etiquetas "Vencido" y "Este viernes" en la fecha de pago');
    ok(!/YaPagado/.test(txt), 'lo ya pagado no figura en A pagar');
    ok(/Banco Galicia/.test(txt), 'muestra de qué cuenta sale');
    // Filtros por tipo y categoría
    await A.selectOption('#pagos-tipo-filter','fijo');
    txt=await A.textContent('#pagos-apagar');
    ok(/EsteViernes/.test(txt)&&!/Vencido|Proximo|SinFecha/.test(txt), 'filtro Costos fijos: solo los gastos fijos');
    await A.selectOption('#pagos-tipo-filter','obra');
    const cats=await A.$$eval('#pagos-cat-filter option',o=>o.map(x=>x.value));
    ok(cats.includes('obra|materiaPrima')&&!cats.some(c=>c.startsWith('fijo|')), 'con Gastos de obra, las categorías son las de obra');
    await A.selectOption('#pagos-cat-filter','obra|combustible');
    ok(/No hay nada pendiente de pago con este filtro/.test(await A.textContent('#pagos-apagar')), 'filtro por categoría');
    await A.selectOption('#pagos-tipo-filter','todos');
    // Pasar al viernes
    await A.click('#pagos-apagar tr:has-text("SinFecha") >> text=Pasar al viernes');
    await esperarGuardado(A);
    let s=await dump(); let p=s.pagos.find(x=>x.id==='SinFecha');
    ok(p.fechaPago===viernes, '"Pasar al viernes" le pone la fecha del viernes ('+viernes+')');
    ok(viernes>hoy ? (p.pagosRealizados.length===1&&p.pagosRealizados[0].aplicado===false) : p.pagosRealizados.length===0, 'queda programado (o pendiente si el viernes es hoy), sin descontar plata');
    txt=await A.textContent('#pagos-apagar');
    ok(await A.evaluate(()=>/Este viernes/.test([...document.querySelectorAll('#pagos-apagar tbody tr')].find(r=>/SinFecha/.test(r.textContent)).textContent)), 'queda marcado "Este viernes"');
    // Pagar con el selector único
    await A.click('#pagos-apagar tr:has-text("Vencido") >> text=Pagar');
    ok((await A.textContent('#modal-content h3'))==='Pagar', 'el modal se llama "Pagar"');
    const salidas=await A.$$eval('#f-salida option',o=>o.map(x=>x.textContent));
    ok(salidas.includes('Banco Galicia')&&salidas.includes('Banco BBVA')&&salidas.includes('Efectivo')&&salidas.includes('FIMA · Obras')&&!salidas.includes('A definir'), 'un solo "Sale de": '+salidas.slice(0,4).join(', ')+'…');
    await A.selectOption('#f-salida','Transferencia BBVA'); await A.fill('#f-fecha', hoy);
    const caja0=await A.evaluate(()=>state.caja);
    await A.click('#modal-content .modal-actions .btn-primary');
    await esperarGuardado(A);
    s=await dump(); p=s.pagos.find(x=>x.id==='Vencido');
    ok(p.formaPago==='Transferencia BBVA'&&p.pagosRealizados[0].formaPago==='Transferencia BBVA'&&cerca(await A.evaluate(()=>state.caja),caja0-100), 'pagar por Banco BBVA: descuenta la caja y queda guardado el banco');
    ok(!/Vencido/.test(await A.textContent('#pagos-apagar')), 'lo pagado sale de A pagar');
    await A.click('#pagos-apagar tr:has-text("EsteViernes") >> text=Pagar');
    await A.selectOption('#f-salida','FIMA|obras'); await A.fill('#f-fecha', hoy);
    await A.click('#modal-content .modal-actions .btn-primary');
    await esperarGuardado(A);
    s=await dump(); p=s.pagos.find(x=>x.id==='EsteViernes');
    ok(p.origenFondo==='obras'&&(s.movimientosFima||[]).some(m=>m.tipo==='out'&&m.fondo==='obras'&&m.monto===200), 'pagar desde FIMA · Obras genera el egreso del fondo');
    // Historial
    await A.evaluate(()=>setPagosFilter('historial'));
    txt=await A.textContent('#pagos-body');
    ok(/YaPagado/.test(txt)&&/Vencido/.test(txt)&&/Proximo/.test(txt), 'Historial muestra todo (pagado y pendiente)');
    await A.selectOption('#pagos-tipo-filter','variable');
    txt=await A.textContent('#pagos-body');
    ok(/Proximo/.test(txt)&&!/YaPagado/.test(txt), 'Historial también filtra por tipo');
    await A.evaluate(()=>imprimirPagos());
    ok(/Historial — Gastos variables/.test(await A.evaluate(()=>window.__impreso)), 'PDF con el filtro elegido');
    // Cargar gasto: formulario corto
    await A.evaluate(()=>{ setPagosFilter('apagar'); setPagosTipoFilter('todos'); });
    await A.click('text=+ Cargar gasto');
    ok((await A.textContent('#modal-content h3'))==='Cargar gasto / factura', 'el formulario se llama "Cargar gasto / factura"');
    ok(!(await A.isVisible('#f-percep-iva'))&&!(await A.isVisible('#f-numero-oc'))&&await A.isVisible('#f-unitario')&&await A.isVisible('#f-salida'), 'percepciones y Nº de OC quedan plegados; importe y "Sale de" a la vista');
    const desborde=await A.evaluate(()=>{ const m=document.querySelector('#modal-content').getBoundingClientRect(); return [...document.querySelectorAll('#modal-content input:not([type=hidden]),#modal-content select')].filter(e=>e.offsetParent).some(e=>e.getBoundingClientRect().right>m.right-20); });
    ok(!desborde, 'ningún campo se sale del recuadro');
    await A.click('#wrap-mas summary');
    ok(await A.isVisible('#f-percep-iva'), '"+ Más datos de la factura" despliega percepciones, fecha y Nº de OC');
    await A.evaluate(()=>closeModal());
    await A.evaluate(()=>{ state.pagos.find(p=>p.id==='Proximo').percepcionIva=10; openModalCompra(null,'Proximo'); });
    ok(await A.isVisible('#f-percep-iva'), 'al editar un gasto con percepciones, los datos de la factura se abren solos');
    await A.evaluate(()=>closeModal());
    // Gasto nuevo de obra, pagado hoy desde Efectivo
    await A.evaluate(()=>{ openModalCompra('ob1'); });
    await A.fill('#f-concepto','Tornillos'); await A.fill('#f-unitario','50');
    await A.uncheck('#f-sinfecha'); await A.fill('#f-fechapago', hoy); await A.selectOption('#f-salida','Efectivo');
    await A.click('#modal-content .modal-actions .btn-primary');
    await esperarGuardado(A);
    s=await dump(); p=s.pagos.find(x=>x.concepto==='Tornillos');
    ok(p&&p.formaPago==='Efectivo'&&p.monto===50&&p.pagosRealizados.length===1, 'un gasto cargado con fecha de hoy y "Sale de: Efectivo" queda pagado');
    // Usar de stock: solo pide la cantidad
    await A.evaluate(()=>{ openModalCompra('ob1'); document.getElementById('f-cat').value='materiaPrima'; onCategoriaChange(); document.getElementById('f-usostock').checked=true; onUsoStockChange(); });
    ok(await A.isVisible('#f-cantidad')&&!(await A.isVisible('#wrap-mas summary'))&&!(await A.isVisible('#f-salida')), 'con "Utilizado de stock" se ve la cantidad y no los datos de pago');
    await A.evaluate(()=>closeModal());
    // Celular
    const M=await tab(b,390);
    await M.evaluate(()=>showView('pagos'));
    await M.waitForTimeout(400);
    const w=await M.evaluate(()=>document.documentElement.scrollWidth);
    ok(w<=392, 'a 390px "A pagar" no se desborda ('+w+')');
    await M.evaluate(()=>openModalCompra());
    const w2=await M.evaluate(()=>document.documentElement.scrollWidth);
    ok(w2<=392, 'a 390px el formulario de gasto no se desborda ('+w2+')');
  });
  await b.close();
  console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK');
  process.exit(fails?1:0);
})();
