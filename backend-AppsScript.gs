/**
 * Aislaciones Quilmes — backend de Google Apps Script
 *
 * Qué hace:
 *  - Guarda y lee todo el estado de la app (obras, pagos, órdenes de
 *    compra, proveedores, stock, jornales, FIMA, datos de la empresa)
 *    en las hojas de este Google Sheet.
 *  - Recibe archivos sueltos (facturas, remitos, OC firmadas) desde la
 *    app y los sube a la carpeta de Drive del negocio.
 *
 * CÓMO INSTALARLO (una sola vez):
 *  1. Abrí el Google Sheet "Aislaciones Quilmes — Base de Datos".
 *  2. Extensiones → Apps Script.
 *  3. Borrá el contenido de Code.gs que aparece por defecto y pegá
 *     TODO este archivo en su lugar.
 *  4. Reemplazá la constante SECRET de más abajo por una clave propia
 *     (cualquier texto largo que solo ustedes conozcan).
 *  5. Guardá (ícono de disquete).
 *  6. Ejecutá una vez la función `setup` desde el menú de arriba
 *     (seleccioná "setup" en el desplegable de funciones y tocá ▶).
 *     La primera vez te va a pedir autorización — es tu propia cuenta,
 *     aceptá los permisos.
 *  7. Implementar → Nueva implementación → tipo "Aplicación web".
 *     - Ejecutar como: Yo (tu cuenta)
 *     - Quién tiene acceso: Cualquier usuario
 *     Desplegar, y copiá la URL que te da (termina en /exec).
 *  8. Esa URL y el SECRET son los dos datos que hay que pegar en
 *     index.html (state-api-config.js) para conectar la app.
 */

// ⚠️ Cambiá esto por una clave propia antes de desplegar.
const SECRET = 'CAMBIAR-ESTA-CLAVE-POR-UNA-PROPIA';

// ID de la carpeta de Drive donde se suben los archivos sueltos de las obras.
const CARPETA_DOCUMENTOS_ID = '1ufrXSSoEzAitD_t3Z4Qa7tScXEdpBtux';
// Subcarpeta (dentro de la de documentos) con el nombre dado — el código de
// la obra, o "Facturas de gastos" —; si no existe, se crea. Sin nombre, la raíz.
function carpetaDe_(nombre) {
  const raiz = DriveApp.getFolderById(CARPETA_DOCUMENTOS_ID);
  const limpio = String(nombre || '').replace(/[\\/]/g, '-').trim();
  if (!limpio) return raiz;
  const it = raiz.getFoldersByName(limpio);
  return it.hasNext() ? it.next() : raiz.createFolder(limpio);
}

const SHEET_NAMES = {
  config: 'Config',
  fondos: 'Fondos',
  obras: 'Obras',
  pagos: 'Pagos',
  ordenesCompra: 'OrdenesCompra',
  proveedores: 'Proveedores',
  stock: 'Stock',
  stockMovimientos: 'StockMovimientos',
  trabajadores: 'Trabajadores',
  jornales: 'Jornales',
  movimientosFima: 'MovimientosFima',
  datosEmpresa: 'DatosEmpresa',
  eliminados: 'Eliminados',
  costosFijos: 'CostosFijos',
};

const SCHEMAS = {
  config: ['caja', 'rev'],
  fondos: ['fondo', 'monto'],
  obras: ['id', 'code', 'cliente', 'encargado', 'fechaInicio', 'estado',
    'presupuestoJSON', 'presupuestoDetalleJSON', 'presupuestoResumenJSON',
    'realJSON', 'ingresosJSON', 'ingresosListJSON', 'facturasVentaJSON', 'documentosJSON',
    'sinCobrosPendientes', 'jornalesConfigJSON', 'comisionOverrideJSON', 'impuestosRealJSON'],
  pagos: ['id', 'tipo', 'obraId', 'categoria', 'concepto', 'cantidad', 'unitario',
    'ivaAplica', 'monto', 'proveedorId', 'numeroFactura', 'fechaFactura', 'formaPago',
    'fechaPago', 'numeroOC', 'origenFondo', 'pagosRealizadosJSON', 'vinculoJSON', 'percepcionesJSON',
    // Link a la factura subida a Drive.
    'facturaUrl'],
  ordenesCompra: ['id', 'numero', 'fecha', 'solicitante', 'tipo', 'obraId', 'categoria',
    'itemsJSON', 'monto', 'ivaAplica', 'proveedorId', 'estado', 'comentarioDueno', 'pagoId',
    'cotizacionUsd', 'notaMaterial', 'notaGeneral', 'moneda', 'obraIdsJSON', 'pagoIdsJSON', 'firmaTesoreria'],
  proveedores: ['id', 'nombre', 'cuit', 'telefono', 'email'],
  stock: ['id', 'nombre', 'unidad', 'cantidad', 'costoUnitario', 'categoria', 'stockMinimo'],
  stockMovimientos: ['id', 'fecha', 'tipo', 'stockId', 'cantidad', 'obraId', 'monto'],
  // configJSON: tipo ('mensual' | 'dia'), valorDia y valores propios
  // (horaExtra, viaje, descuentoAusencia, presentismo).
  trabajadores: ['id', 'nombre', 'puesto', 'sueldoMensual', 'configJSON'],
  jornales: ['id', 'trabajadorId', 'obraId', 'semanaInicio', 'diasJSON'],
  movimientosFima: ['fecha', 'fondo', 'obraId', 'concepto', 'tipo', 'monto', 'subcategoria', 'id'],
  datosEmpresa: ['nombre', 'cuit', 'telefono', 'email', 'direccion', 'localidad',
    'condicionImpositiva', 'condicionesGenerales', 'logoDataUrl',
    'firmaSolicitaNombre', 'firmaSolicitaImg', 'firmaApruebaNombre', 'firmaApruebaImg',
    'firmaTesoreriaNombre', 'firmaTesoreriaImg', 'valoresJornalesJSON',
    // impuestosConfigJSON: alícuotas de la empresa para Resultados
    // (Ganancias estimado, impuesto a los débitos y créditos).
    'impuestosConfigJSON',
    // saldosViernesJSON: saldos al iniciar el día de la hoja "Pagos del
    // viernes", por fecha (los ve todo el equipo).
    'saldosViernesJSON',
    // Para el presupuesto y el remito del cliente.
    'ingBrutos', 'inicioActividades'],
  eliminados: ['coleccion', 'id', 'fecha'],
  // Conceptos de la grilla de Costos fijos (Pagos → Costos fijos).
  costosFijos: ['id', 'nombre', 'categoria', 'montoMensual', 'formaPago', 'diaPago'],
};

// ---- Registro de borrados ("Eliminados") ----
// La app reescribe la planilla entera en cada guardado, así que una
// pestaña vieja (abierta desde antes de que alguien borrara algo, o con
// una versión anterior de la app) podía volver a guardar un registro ya
// borrado y "resucitarlo". Para cortar eso de raíz, acá se guarda la lista
// de todo lo que se borró (colección + id) y el backend nunca vuelve a
// escribir ni a devolver un registro que esté en esa lista — venga de
// donde venga el guardado. Esta hoja no se reescribe nunca: solo se le
// agregan filas.
const COLECCIONES_BORRABLES_ = ['obras', 'pagos', 'ordenesCompra', 'proveedores', 'stock',
  'stockMovimientos', 'trabajadores', 'jornales', 'movimientosFima', 'costosFijos'];

// Campos de un pago que lo atan a la grilla de Costos fijos (costoFijoId +
// periodo; también el pago de cada quincena de jornales) o lo marcan como
// adelanto de sueldo (trabajadorId + quincena de la que se descuenta). Se guardan juntos en la columna vinculoJSON.
const CAMPOS_VINCULO_PAGO_ = ['costoFijoId', 'periodo', 'trabajadorId', 'descuentaPeriodo', 'descuentaQuincena', 'nota'];

function leerEliminados_(ss) {
  const sh = getOrCreateSheet_(ss, SHEET_NAMES.eliminados, SCHEMAS.eliminados);
  return sheetToRows_(sh, SCHEMAS.eliminados)
    .map(r => ({ coleccion: String(r.coleccion), id: String(r.id) }))
    .filter(e => e.coleccion && e.id);
}

function setDeEliminados_(lista) {
  const set = {};
  lista.forEach(e => { set[e.coleccion + '|' + e.id] = true; });
  return set;
}

/** Agrega a la hoja los borrados nuevos que manda la app (los ya registrados se ignoran). */
function registrarEliminados_(ss, set, nuevos) {
  const hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const filas = [];
  (nuevos || []).forEach(e => {
    if (!e || COLECCIONES_BORRABLES_.indexOf(e.coleccion) === -1) return;
    const id = String(e.id || '');
    if (!id || id.length > 200 || set[e.coleccion + '|' + id]) return;
    set[e.coleccion + '|' + id] = true;
    filas.push([e.coleccion, id, hoy]);
  });
  if (!filas.length) return;
  const sh = getOrCreateSheet_(ss, SHEET_NAMES.eliminados, SCHEMAS.eliminados);
  sh.getRange(sh.getLastRow() + 1, 1, filas.length, SCHEMAS.eliminados.length).setValues(filas);
}

/** Saca del state cualquier registro que figure como borrado. */
function filtrarEliminados_(state, set) {
  COLECCIONES_BORRABLES_.forEach(k => {
    if (Array.isArray(state[k])) state[k] = state[k].filter(x => !(x && x.id && set[k + '|' + x.id]));
  });
}

function getSs_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Corré esto una sola vez desde el editor para crear todas las hojas con sus columnas. */
function setup() {
  const ss = getSs_();
  Object.keys(SHEET_NAMES).forEach(key => {
    getOrCreateSheet_(ss, SHEET_NAMES[key], SCHEMAS[key]);
  });
  const defaultSheet = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1) ss.deleteSheet(defaultSheet);
  SpreadsheetApp.getUi().alert('Listo — se crearon todas las hojas.');
}

/**
 * Corré esto manualmente (una vez) para chequear si quedó algún ID
 * repetido de pruebas anteriores (antes de que se corrigiera el generador
 * de IDs). Solo reporta, no modifica nada — muestra un cartel con lo que
 * encontró para decidir a mano si hace falta corregir algo.
 */
function diagnosticarIdsDuplicados() {
  const ss = getSs_();
  const entidades = ['obras', 'pagos', 'ordenesCompra', 'proveedores', 'stock', 'stockMovimientos', 'trabajadores', 'jornales'];
  const reporte = [];
  entidades.forEach(key => {
    const sh = ss.getSheetByName(SHEET_NAMES[key]);
    if (!sh) return;
    const rows = sheetToRows_(sh, SCHEMAS[key]);
    const porId = {};
    rows.forEach(r => { (porId[r.id] = porId[r.id] || []).push(r); });
    Object.keys(porId).forEach(id => {
      if (porId[id].length > 1) {
        const detalle = porId[id].map(r => r.code || r.nombre || r.concepto || r.numero || '').join(' | ');
        reporte.push(SHEET_NAMES[key] + ': id "' + id + '" repetido ' + porId[id].length + ' veces (' + detalle + ')');
      }
    });
  });
  const mensaje = reporte.length ? reporte.join('\n') : 'No se encontraron IDs duplicados.';
  Logger.log(mensaje);
  SpreadsheetApp.getUi().alert(reporte.length ? 'Se encontraron IDs duplicados:' : 'Todo OK', mensaje, SpreadsheetApp.getUi().ButtonSet.OK);
}

function sheetToRows_(sh, headers) {
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter(row => row.some(cell => cell !== '' && cell !== null))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i]; });
      return obj;
    });
}

function parseJsonField_(value, fallback) {
  if (value === '' || value === null || value === undefined) return fallback;
  try { return JSON.parse(value); } catch (e) { return fallback; }
}

function toBool_(v) { return v === true || v === 'true' || v === 'TRUE'; }
function toNumOrNull_(v) { return (v === '' || v === null || v === undefined) ? null : Number(v); }
function toStrOrNull_(v) { return (v === '' || v === null || v === undefined) ? null : String(v); }
// Google Sheets auto-detecta como fecha cualquier celda a la que se le
// escriba un texto tipo "2026-07-27", y a partir de ahí getValues() la
// devuelve como objeto Date (no como texto) — si ese objeto se convierte a
// string con String()/concatenación en vez de formatearlo, sale algo como
// "Mon Jul 27 2026 00:00:00 GMT-0300 (hora estándar de Argentina)". Esta
// función siempre devuelve "yyyy-MM-dd" limpio, venga la celda como Date o
// como texto.
function toDateStr_(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v);
}

/** Convierte todas las hojas al mismo objeto `state` que usa la app. */
function readState_() {
  const ss = getSs_();
  Object.keys(SHEET_NAMES).forEach(key => getOrCreateSheet_(ss, SHEET_NAMES[key], SCHEMAS[key]));

  const configRows = sheetToRows_(ss.getSheetByName(SHEET_NAMES.config), SCHEMAS.config);
  const caja = configRows.length ? Number(configRows[0].caja) || 0 : 0;
  const rev = configRows.length ? Number(configRows[0].rev) || 0 : 0;

  const fondos = {};
  sheetToRows_(ss.getSheetByName(SHEET_NAMES.fondos), SCHEMAS.fondos).forEach(r => {
    fondos[r.fondo] = Number(r.monto) || 0;
  });

  const obras = sheetToRows_(ss.getSheetByName(SHEET_NAMES.obras), SCHEMAS.obras).map(r => ({
    id: r.id, code: r.code, cliente: r.cliente, encargado: r.encargado,
    fechaInicio: toDateStr_(r.fechaInicio), estado: r.estado, sinCobrosPendientes: toBool_(r.sinCobrosPendientes),
    presupuesto: parseJsonField_(r.presupuestoJSON, { materiaPrima: 0, manoObra: 0, logistica: 0, estadia: 0 }),
    presupuestoDetalle: parseJsonField_(r.presupuestoDetalleJSON, null),
    presupuestoResumen: parseJsonField_(r.presupuestoResumenJSON, {}),
    real: parseJsonField_(r.realJSON, { materiaPrima: 0, manoObra: 0, logistica: 0, estadia: 0, otros: 0 }),
    ingresos: parseJsonField_(r.ingresosJSON, { facturado: 0, cobrado: 0 }),
    ingresosList: parseJsonField_(r.ingresosListJSON, []),
    facturasVenta: parseJsonField_(r.facturasVentaJSON, []),
    documentos: parseJsonField_(r.documentosJSON, []),
    jornalesConfig: parseJsonField_(r.jornalesConfigJSON, { asignados: [], horasExtra: {} }),
    comisionOverride: parseJsonField_(r.comisionOverrideJSON, null),
    impuestosReal: parseJsonField_(r.impuestosRealJSON, null),
  }));

  const pagosRows = sheetToRows_(ss.getSheetByName(SHEET_NAMES.pagos), SCHEMAS.pagos);
  const pagosVinculoRaw_ = pagosRows.map(r => r.vinculoJSON);
  const pagosPercepRaw_ = pagosRows.map(r => r.percepcionesJSON);
  const pagos = pagosRows.map(r => ({
    id: r.id, tipo: r.tipo, obraId: toStrOrNull_(r.obraId), categoria: toStrOrNull_(r.categoria),
    concepto: r.concepto, cantidad: Number(r.cantidad) || 0, unitario: Number(r.unitario) || 0,
    ivaAplica: toBool_(r.ivaAplica), monto: Number(r.monto) || 0,
    proveedorId: toStrOrNull_(r.proveedorId), numeroFactura: toStrOrNull_(r.numeroFactura),
    fechaFactura: toDateStr_(r.fechaFactura), formaPago: r.formaPago,
    fechaPago: toDateStr_(r.fechaPago), numeroOC: toStrOrNull_(r.numeroOC),
    origenFondo: toStrOrNull_(r.origenFondo),
    pagosRealizados: parseJsonField_(r.pagosRealizadosJSON, []),
  }));
  pagos.forEach((p, i) => {
    const v = parseJsonField_(pagosVinculoRaw_[i], {});
    CAMPOS_VINCULO_PAGO_.forEach(k => { if (v && v[k] !== undefined && v[k] !== null) p[k] = v[k]; });
    const pc = parseJsonField_(pagosPercepRaw_[i], {}) || {};
    if (pc.percepcionIva) p.percepcionIva = Number(pc.percepcionIva) || 0;
    if (pc.percepcionIibb) p.percepcionIibb = Number(pc.percepcionIibb) || 0;
    if (pc.percepcionGanancias) p.percepcionGanancias = Number(pc.percepcionGanancias) || 0;
    if (pagosRows[i].facturaUrl) p.facturaUrl = String(pagosRows[i].facturaUrl);
  });

  const ordenesCompra = sheetToRows_(ss.getSheetByName(SHEET_NAMES.ordenesCompra), SCHEMAS.ordenesCompra).map(r => ({
    id: r.id, numero: r.numero, fecha: toDateStr_(r.fecha), solicitante: r.solicitante, tipo: r.tipo,
    obraId: toStrOrNull_(r.obraId), categoria: toStrOrNull_(r.categoria),
    items: parseJsonField_(r.itemsJSON, []), monto: Number(r.monto) || 0, ivaAplica: toBool_(r.ivaAplica),
    proveedorId: toStrOrNull_(r.proveedorId), estado: r.estado,
    comentarioDueno: toStrOrNull_(r.comentarioDueno), pagoId: toStrOrNull_(r.pagoId),
    cotizacionUsd: toNumOrNull_(r.cotizacionUsd), notaMaterial: r.notaMaterial || '',
    notaGeneral: r.notaGeneral || '', moneda: r.moneda || 'ars',
    obraIds: parseJsonField_(r.obraIdsJSON, undefined), pagoIds: parseJsonField_(r.pagoIdsJSON, []),
    firmaTesoreria: toBool_(r.firmaTesoreria),
  }));

  const proveedores = sheetToRows_(ss.getSheetByName(SHEET_NAMES.proveedores), SCHEMAS.proveedores);
  const stock = sheetToRows_(ss.getSheetByName(SHEET_NAMES.stock), SCHEMAS.stock).map(r => ({
    id: r.id, nombre: r.nombre, unidad: r.unidad, cantidad: Number(r.cantidad) || 0,
    costoUnitario: Number(r.costoUnitario) || 0,
    categoria: r.categoria || '', stockMinimo: Number(r.stockMinimo) || 0,
  }));
  const stockMovimientos = sheetToRows_(ss.getSheetByName(SHEET_NAMES.stockMovimientos), SCHEMAS.stockMovimientos).map(r => ({
    id: r.id, fecha: toDateStr_(r.fecha), tipo: r.tipo, stockId: r.stockId,
    cantidad: Number(r.cantidad) || 0, obraId: toStrOrNull_(r.obraId), monto: Number(r.monto) || 0,
  }));
  const trabajadores = sheetToRows_(ss.getSheetByName(SHEET_NAMES.trabajadores), SCHEMAS.trabajadores).map(r => ({
    id: r.id, nombre: r.nombre, puesto: r.puesto, sueldoMensual: Number(r.sueldoMensual) || 0,
    ...configTrabajador_(r.configJSON),
  }));
  // "obraId" a nivel de fila quedó en desuso (cada día de "dias" guarda su
  // propia obra); se sigue leyendo por compatibilidad con datos viejos, pero
  // ya no se usa en la app.
  const jornales = sheetToRows_(ss.getSheetByName(SHEET_NAMES.jornales), SCHEMAS.jornales).map(r => ({
    id: r.id, trabajadorId: r.trabajadorId, obraId: toStrOrNull_(r.obraId),
    semanaInicio: toDateStr_(r.semanaInicio),
    dias: parseJsonField_(r.diasJSON, Array(7).fill(0).map(function(){ return {estado:'sin_obra', obraId:null}; })),
  }));
  const movimientosFima = sheetToRows_(ss.getSheetByName(SHEET_NAMES.movimientosFima), SCHEMAS.movimientosFima).map(r => ({
    fecha: toDateStr_(r.fecha), fondo: r.fondo, obraId: toStrOrNull_(r.obraId), concepto: r.concepto,
    tipo: r.tipo, monto: Number(r.monto) || 0, subcategoria: toStrOrNull_(r.subcategoria),
    id: toStrOrNull_(r.id),
  }));

  const empresaRows = sheetToRows_(ss.getSheetByName(SHEET_NAMES.datosEmpresa), SCHEMAS.datosEmpresa);
  const datosEmpresa = empresaRows.length ? empresaRows[0] : {};
  datosEmpresa.valoresJornales = parseJsonField_(datosEmpresa.valoresJornalesJSON, undefined);
  delete datosEmpresa.valoresJornalesJSON;
  datosEmpresa.impuestosConfig = parseJsonField_(datosEmpresa.impuestosConfigJSON, undefined);
  delete datosEmpresa.impuestosConfigJSON;
  datosEmpresa.saldosViernes = parseJsonField_(datosEmpresa.saldosViernesJSON, undefined);
  delete datosEmpresa.saldosViernesJSON;

  const costosFijos = sheetToRows_(ss.getSheetByName(SHEET_NAMES.costosFijos), SCHEMAS.costosFijos).map(r => ({
    id: String(r.id), nombre: String(r.nombre), categoria: r.categoria || 'otros',
    montoMensual: Number(r.montoMensual) || 0, formaPago: r.formaPago || 'A definir', diaPago: Number(r.diaPago) || 1,
  }));

  return { caja, rev, fondos, obras, pagos, ordenesCompra, proveedores, stock, stockMovimientos,
    trabajadores, jornales, movimientosFima, datosEmpresa, costosFijos };
}

function writeRows_(sh, headers, rows, rowToArray) {
  sh.getRange(1, 1, 1, headers.length).setValues([headers]);
  const lastRow = sh.getLastRow();
  if (lastRow > 1) sh.getRange(2, 1, lastRow - 1, headers.length).clearContent();
  if (!rows.length) return;
  const values = rows.map(rowToArray);
  sh.getRange(2, 1, values.length, headers.length).setValues(values);
}

/** Recibe el `state` completo (como lo tiene la app) y reescribe todas las hojas. */
function writeState_(state) {
  const ss = getSs_();
  Object.keys(SHEET_NAMES).forEach(key => getOrCreateSheet_(ss, SHEET_NAMES[key], SCHEMAS[key]));

  writeRows_(ss.getSheetByName(SHEET_NAMES.config), SCHEMAS.config,
    [{ caja: state.caja || 0, rev: state.rev || 0 }], r => [r.caja, r.rev]);

  const fondosRows = Object.keys(state.fondos || {}).map(k => ({ fondo: k, monto: state.fondos[k] }));
  writeRows_(ss.getSheetByName(SHEET_NAMES.fondos), SCHEMAS.fondos, fondosRows, r => [r.fondo, r.monto]);

  // Una pestaña con una versión vieja de la app (que no conoce estos
  // campos) los manda sin definir: se conserva lo que ya estaba guardado.
  const obrasSh = ss.getSheetByName(SHEET_NAMES.obras);
  const impuestosPrevios = {};
  sheetToRows_(obrasSh, SCHEMAS.obras).forEach(r => { impuestosPrevios[r.id] = r.impuestosRealJSON || ''; });
  const pagosSh = ss.getSheetByName(SHEET_NAMES.pagos);
  const percepPrevias = {};
  const facturaPrevia = {};
  sheetToRows_(pagosSh, SCHEMAS.pagos).forEach(r => { percepPrevias[r.id] = r.percepcionesJSON || ''; facturaPrevia[r.id] = r.facturaUrl || ''; });

  writeRows_(obrasSh, SCHEMAS.obras, state.obras || [], o => [
    o.id, o.code, o.cliente, o.encargado, o.fechaInicio, o.estado,
    JSON.stringify(o.presupuesto || {}), JSON.stringify(o.presupuestoDetalle || null),
    JSON.stringify(o.presupuestoResumen || {}), JSON.stringify(o.real || {}),
    JSON.stringify(o.ingresos || {}), JSON.stringify(o.ingresosList || []),
    JSON.stringify(o.facturasVenta || []), JSON.stringify(o.documentos || []),
    o.sinCobrosPendientes ? 'TRUE' : 'FALSE',
    JSON.stringify(o.jornalesConfig || { asignados: [], horasExtra: {} }),
    JSON.stringify(o.comisionOverride || null),
    o.impuestosReal !== undefined ? JSON.stringify(o.impuestosReal || null) : (impuestosPrevios[o.id] || ''),
  ]);

  writeRows_(pagosSh, SCHEMAS.pagos, state.pagos || [], p => [
    p.id, p.tipo, p.obraId, p.categoria, p.concepto, p.cantidad, p.unitario, p.ivaAplica,
    p.monto, p.proveedorId, p.numeroFactura, p.fechaFactura, p.formaPago, p.fechaPago,
    p.numeroOC || '', p.origenFondo || '', JSON.stringify(p.pagosRealizados || []),
    vinculoPagoJSON_(p),
    (p.percepcionIva !== undefined || p.percepcionIibb !== undefined || p.percepcionGanancias !== undefined)
      ? JSON.stringify({ percepcionIva: Number(p.percepcionIva) || 0, percepcionIibb: Number(p.percepcionIibb) || 0, percepcionGanancias: Number(p.percepcionGanancias) || 0 })
      : (percepPrevias[p.id] || ''),
    // Una pestaña con la versión vieja de la app no manda facturaUrl: se conserva.
    p.facturaUrl !== undefined ? (p.facturaUrl || '') : (facturaPrevia[p.id] || ''),
  ]);

  writeRows_(ss.getSheetByName(SHEET_NAMES.ordenesCompra), SCHEMAS.ordenesCompra, state.ordenesCompra || [], o => [
    o.id, o.numero, o.fecha, o.solicitante, o.tipo, o.obraId, o.categoria,
    JSON.stringify(o.items || []), o.monto, o.ivaAplica ? 'TRUE' : 'FALSE', o.proveedorId, o.estado, o.comentarioDueno,
    o.pagoId, o.cotizacionUsd, o.notaMaterial || '', o.notaGeneral || '', o.moneda || 'ars',
    o.obraIds && o.obraIds.length ? JSON.stringify(o.obraIds) : '', JSON.stringify(o.pagoIds || []),
    o.firmaTesoreria ? 'TRUE' : 'FALSE',
  ]);

  writeRows_(ss.getSheetByName(SHEET_NAMES.proveedores), SCHEMAS.proveedores, state.proveedores || [],
    p => [p.id, p.nombre, p.cuit || '', p.telefono || '', p.email || '']);

  writeRows_(ss.getSheetByName(SHEET_NAMES.stock), SCHEMAS.stock, state.stock || [],
    s => [s.id, s.nombre, s.unidad, s.cantidad, s.costoUnitario, s.categoria || '', s.stockMinimo || 0]);

  writeRows_(ss.getSheetByName(SHEET_NAMES.stockMovimientos), SCHEMAS.stockMovimientos, state.stockMovimientos || [],
    m => [m.id, m.fecha, m.tipo, m.stockId, m.cantidad, m.obraId, m.monto]);

  writeRows_(ss.getSheetByName(SHEET_NAMES.trabajadores), SCHEMAS.trabajadores, state.trabajadores || [],
    t => [t.id, t.nombre, t.puesto, t.sueldoMensual || 0,
      JSON.stringify({ tipo: t.tipo || 'mensual', valorDia: t.valorDia || 0, valores: t.valores || {} })]);

  writeRows_(ss.getSheetByName(SHEET_NAMES.jornales), SCHEMAS.jornales, state.jornales || [],
    j => [j.id, j.trabajadorId, '', j.semanaInicio, JSON.stringify(j.dias || [])]);

  writeRows_(ss.getSheetByName(SHEET_NAMES.movimientosFima), SCHEMAS.movimientosFima, state.movimientosFima || [],
    m => [m.fecha, m.fondo, m.obraId, m.concepto, m.tipo, m.monto, m.subcategoria || '', m.id || '']);

  const e = state.datosEmpresa || {};
  // Una pestaña con una versión vieja de la app (que todavía no conoce las
  // firmas) manda los datos de la empresa sin esos campos: en ese caso se
  // conservan los que ya estaban guardados en vez de borrarlos.
  const empresaSh = ss.getSheetByName(SHEET_NAMES.datosEmpresa);
  const empresaPrevia = sheetToRows_(empresaSh, SCHEMAS.datosEmpresa)[0] || {};
  const campoFirma = k => (e[k] !== undefined ? e[k] : empresaPrevia[k]) || '';
  writeRows_(empresaSh, SCHEMAS.datosEmpresa, [e], e => [
    e.nombre || '', e.cuit || '', e.telefono || '', e.email || '', e.direccion || '',
    e.localidad || '', e.condicionImpositiva || '', e.condicionesGenerales || '', e.logoDataUrl || '',
    campoFirma('firmaSolicitaNombre'), campoFirma('firmaSolicitaImg'), campoFirma('firmaApruebaNombre'), campoFirma('firmaApruebaImg'),
    campoFirma('firmaTesoreriaNombre'), campoFirma('firmaTesoreriaImg'),
    e.valoresJornales !== undefined ? JSON.stringify(e.valoresJornales || {}) : (empresaPrevia.valoresJornalesJSON || ''),
    e.impuestosConfig !== undefined ? JSON.stringify(e.impuestosConfig || {}) : (empresaPrevia.impuestosConfigJSON || ''),
    e.saldosViernes !== undefined ? JSON.stringify(e.saldosViernes || {}) : (empresaPrevia.saldosViernesJSON || ''),
    campoFirma('ingBrutos'), campoFirma('inicioActividades'),
  ]);

  // Igual: si el guardado viene de una versión vieja de la app (sin esta
  // lista), no se toca esa hoja.
  if (Array.isArray(state.costosFijos)) {
    writeRows_(ss.getSheetByName(SHEET_NAMES.costosFijos), SCHEMAS.costosFijos, state.costosFijos,
      c => [c.id, c.nombre, c.categoria || 'otros', c.montoMensual || 0, c.formaPago || '', c.diaPago || 1]);
  }
}

function configTrabajador_(raw) {
  const c = parseJsonField_(raw, {}) || {};
  return { tipo: c.tipo === 'dia' ? 'dia' : 'mensual', valorDia: Number(c.valorDia) || 0, valores: c.valores || {} };
}

function vinculoPagoJSON_(p) {
  const v = {};
  CAMPOS_VINCULO_PAGO_.forEach(k => { if (p[k] !== undefined && p[k] !== null && p[k] !== '') v[k] = p[k]; });
  return Object.keys(v).length ? JSON.stringify(v) : '';
}

function checkAuth_(secret) {
  return secret === SECRET;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const secret = e.parameter.secret;
  if (!checkAuth_(secret)) return jsonOut_({ error: 'unauthorized' });
  try {
    const ss = getSs_();
    const eliminados = leerEliminados_(ss);
    const state = readState_();
    filtrarEliminados_(state, setDeEliminados_(eliminados));
    return jsonOut_({ ok: true, state: state, eliminados: eliminados });
  } catch (err) {
    return jsonOut_({ error: String(err) });
  }
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOut_({ error: 'bad_json' });
  }
  if (!checkAuth_(body.secret)) return jsonOut_({ error: 'unauthorized' });

  let lock;
  try {
    lock = LockService.getScriptLock();
    lock.waitLock(20000);
  } catch (err) {
    // Si no se pudo conseguir el lock (varias personas guardando casi a la
    // vez), devolvemos un error prolijo en vez de dejar que la excepción
    // se escape sin formato — así el frontend lo puede reintentar en vez
    // de fallar en silencio.
    return jsonOut_({ error: 'lock_timeout' });
  }
  try {
    if (body.action === 'savePdf') {
      // Documento armado por la app (presupuesto para el cliente, remito):
      // se convierte a PDF y se guarda en la carpeta de la obra.
      const folder = carpetaDe_(body.carpeta);
      const pdf = Utilities.newBlob(body.html || '', 'text/html', 'documento.html').getAs('application/pdf');
      pdf.setName(body.fileName || 'documento.pdf');
      const file = folder.createFile(pdf);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return jsonOut_({ ok: true, url: file.getUrl(), fileId: file.getId() });
    }
    if (body.action === 'uploadFile') {
      const folder = carpetaDe_(body.carpeta);
      const bytes = Utilities.base64Decode(body.fileBase64);
      const blob = Utilities.newBlob(bytes, body.mimeType || 'application/octet-stream', body.fileName || 'archivo');
      const file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return jsonOut_({ ok: true, url: file.getUrl(), fileId: file.getId() });
    }
    // Guardado normal: antes de reescribir, chequeamos que nadie haya guardado
    // cambios más nuevos desde que este cliente cargó los datos (evita que una
    // pestaña vieja pise por accidente el trabajo de otra sesión).
    const ss = getSs_();
    const configSheet = getOrCreateSheet_(ss, SHEET_NAMES.config, SCHEMAS.config);
    const configRows = sheetToRows_(configSheet, SCHEMAS.config);
    const currentRev = configRows.length ? (Number(configRows[0].rev) || 0) : 0;
    const clientRev = Number(body.state && body.state.rev) || 0;
    if (clientRev !== currentRev) {
      return jsonOut_({ error: 'conflict', rev: currentRev });
    }
    const newRev = currentRev + 1;
    body.state.rev = newRev;
    // Registra los borrados que manda la app y saca del guardado cualquier
    // registro ya borrado (aunque venga de una pestaña vieja que no se
    // enteró del borrado) — ver "Registro de borrados" más arriba.
    const setEliminados = setDeEliminados_(leerEliminados_(ss));
    registrarEliminados_(ss, setEliminados, body.eliminados);
    filtrarEliminados_(body.state, setEliminados);
    writeState_(body.state);
    return jsonOut_({ ok: true, rev: newRev });
  } catch (err) {
    return jsonOut_({ error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
