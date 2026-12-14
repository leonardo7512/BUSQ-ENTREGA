// ===================================================================
// == SISTEMA DE FOTOS Y ENTREGAS — APLICACIÓN WEB                  ==
// == v4.0.1 — 2026-12-14 (búsqueda rápida)                         ==
// ===================================================================
// Escribe en el libro "Log REG V2" (pestaña "Registros").
//
// Novedades v4.0 — la página nueva es Index.html (la misma de GitHub: BUSQ-ENTREGA/fotos-entregas.html).
//   El link de siempre (…/exec) muestra la página nueva; también abre directo un registro con …/exec?n=34712.
//   • doPost con las acciones que usa la página de GitHub:
//       - buscarRegistro   → datos del registro y sus fotos actuales.
//       - actualizarFotos  → sube VARIAS fotos de una vez (Foto NV 1-3, Doc PPAL,
//                            Foto 1-10, fotos de entrega), cada una a su columna.
//       - registrarEntrega → entregado por, recibido por, fecha y hasta 3 fotos.
//       - actualizarFoto   → igual que antes (lo usa Scriptable en el iPhone).
//   • CORRECCIÓN: la entrega y las fotos se escriben en la fila correcta. Antes se
//     guardaba el NÚMERO DE FILA al buscar; si mientras tanto entraba un registro
//     nuevo (siempre entran en la fila 2 y empujan todo hacia abajo), la entrega
//     quedaba en la fila del pedido de al lado. Ahora, justo antes de escribir, se
//     vuelve a buscar el registro por su NÚMERO, con candado.
//   • Si el registro no se encuentra al momento de guardar, las fotos recién subidas
//     se mandan a la papelera (no quedan sueltas en "Fotos NV").
//   • "Cliente" y "Armado por" se leen de las columnas reales (CLIENTE, ARMADO POR).
//
// Las funciones de la página antigua (processPhotoUpdate, searchRecordForDelivery,
// processDeliveryUpdate) siguen funcionando, ya corregidas.
// ===================================================================

// --- CONFIGURACIÓN PRINCIPAL ---
const SPREADSHEET_ID = '115hygvTHMNtF0KuQ3AcUgbhjA-WO1Nga3Kjra4wBZX0';
const SHEET_NAME = 'Registros';
const DRIVE_PARENT_FOLDER_ID = '1EzTOMUMHzwF2l_dzvh9XxJPXMsoqqRY6';
const DRIVE_SUB_FOLDER_NAME = 'Fotos NV';
const VERSION_FOTOS_ENTREGAS = '4.0.1';

// --- NOMBRES DE COLUMNAS CLAVE ---
const NV_NUMERO_COL_NAME = "Numero NV";         // Columna B
const PEDIDO_NUMERO_COL_NAME = "Numero NV 2";   // Columna K
// Se aceptan varios nombres por si cambia el encabezado (se compara sin mayúsculas ni tildes).
const CLIENTE_COL_NAMES = ["CLIENTE", "Cliente"];
const ARMADO_POR_COL_NAMES = ["ARMADO POR", "Quien Armó", "Quien Armo"];
const ORIGEN_COL_NAMES = ["Origen"];
const VENDEDOR_COL_NAMES = ["Vendedor NV", "Vendedor"];
const TIPO_ENVIO_COL_NAMES = ["TIPO DE ENVIO"];
const COURIER_COL_NAMES = ["CURRIER", "COURIER"];

// --- NOMBRES DE COLUMNAS DE ENTREGA ---
const ENTREGADO_POR_COL = "ENTREGADO POR";
const RECIBIDO_POR_COL = "RECIBIDO POR";
const FECHA_ENTREGA_COL = "ENTREGADO EL";
const FOTO_ENTREGA_1_COL = "FOTO 1 ENTREG";
const FOTO_ENTREGA_2_COL = "FOTO 2 ENT";
const FOTO_ENTREGA_3_COL = "FOTO 3 ENT";

// Columnas de foto que se pueden cambiar (nombre exacto del encabezado).
const COLUMNAS_FOTO = [
  "Foto NV 1 Link", "Foto NV 2 Link", "Foto NV 3 Link",
  "Doc PPAL",
  "Foto 1", "Foto 2", "Foto 3", "Foto 4", "Foto 5",
  "Foto 6", "Foto 7", "Foto 8", "Foto 9", "Foto 10",
  FOTO_ENTREGA_1_COL, FOTO_ENTREGA_2_COL, FOTO_ENTREGA_3_COL
];

// Columnas que se leen para buscar (A..L alcanza para "Numero NV" y "Numero NV 2").
const COLUMNAS_BUSQUEDA = 12;


// ===================================================================
// PÁGINA (Index.html) — el link de siempre
// ===================================================================

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Fotos y Entregas v4.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}


// ===================================================================
// PUNTO DE ENTRADA: Index.html (google.script.run), GitHub y Scriptable (doPost)
// ===================================================================

/** Lo llama Index.html con google.script.run. Mismas acciones que doPost. */
function apiFotosEntregas(body) {
  return ejecutarAccion_(body || {});
}

function doPost(e) {
  let respuesta;
  try {
    respuesta = ejecutarAccion_(JSON.parse(e.postData.contents));
  } catch (err) {
    Logger.log("ERROR en doPost: " + err + "\n" + (err && err.stack));
    respuesta = { status: 'error', success: false, message: `Error interno: ${err.message || err}` };
  }
  return ContentService.createTextOutput(JSON.stringify(respuesta))
    .setMimeType(ContentService.MimeType.JSON);
}

function ejecutarAccion_(body) {
  let respuesta;
  try {
    const accion = body.accion || body.action;

    if (accion === 'buscarRegistro') {
      respuesta = buscarRegistro(body.numero);
    } else if (accion === 'actualizarFotos') {
      respuesta = actualizarFotos(body.numero, body.fotos);
    } else if (accion === 'registrarEntrega') {
      respuesta = registrarEntrega(body);
    } else if (accion === 'actualizarFoto') {
      // Igual que antes (Scriptable del iPhone).
      const resultado = processPhotoUpdate({
        searchId: body.numeroNV,
        photoColumn: body.columnaFoto,
        fileInput: {
          base64Data: body.photoInfo.base64Data,
          mimeType: body.photoInfo.mimeType,
          fileName: body.photoInfo.fileName
        }
      });
      respuesta = { status: resultado.success ? 'success' : 'error', success: resultado.success, message: resultado.message };
    } else if (accion === 'version') {
      respuesta = { success: true, version: VERSION_FOTOS_ENTREGAS };
    } else {
      respuesta = { status: 'error', success: false, message: `Acción no reconocida: ${accion || '(sin especificar)'}` };
    }
  } catch (err) {
    Logger.log("ERROR en ejecutarAccion_: " + err + "\n" + (err && err.stack));
    respuesta = { status: 'error', success: false, message: `Error interno: ${err.message || err}` };
  }
  return respuesta;
}


// ===================================================================
// AYUDAS COMUNES
// ===================================================================

function hojaRegistros_() {
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error(`Hoja "${SHEET_NAME}" no encontrada.`);
  return sheet;
}

function normalizarTexto_(t) {
  return String(t == null ? '' : t).trim().toUpperCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function encabezados_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim());
}

/** Índice (0-based) del primer encabezado que coincida con alguno de los nombres; -1 si no hay. */
function indiceColumna_(headers, nombres) {
  const lista = Array.isArray(nombres) ? nombres : [nombres];
  const norm = headers.map(normalizarTexto_);
  for (const n of lista) {
    const i = norm.indexOf(normalizarTexto_(n));
    if (i !== -1) return i;
  }
  return -1;
}

/**
 * Busca el registro por su número en "Numero NV" (B) o "Numero NV 2" (K).
 * Devuelve { fila (1-based), numero, tipo: "NV" | "NV2" } o null.
 * Se llama SIEMPRE justo antes de escribir, nunca se reutiliza una fila guardada.
 */
function buscarFila_(sheet, headers, numero) {
  const buscado = String(numero == null ? '' : numero).trim();
  if (!buscado) return null;
  const iNv = headers.indexOf(NV_NUMERO_COL_NAME);
  const iNv2 = headers.indexOf(PEDIDO_NUMERO_COL_NAME);
  if (iNv === -1 && iNv2 === -1) throw new Error('No se encontraron las columnas "Numero NV" ni "Numero NV 2".');
  const ultimaFila = sheet.getLastRow();
  if (ultimaFila < 2) return null;
  // v4.0.1 — Búsqueda rápida con TextFinder (antes se leía todo el log: ~20 s).
  // Igual que antes: gana la fila de más arriba; si en esa fila calza "Numero NV", es NV.
  const candidatos = [];
  [[iNv, 'NV'], [iNv2, 'NV2']].forEach(([col, tipo]) => {
    if (col === -1) return;
    const celda = sheet.getRange(2, col + 1, ultimaFila - 1, 1)
      .createTextFinder(buscado).matchCase(false).matchEntireCell(true).findNext();
    if (celda) candidatos.push({ fila: celda.getRow(), numero: String(celda.getDisplayValue()).trim(), tipo: tipo });
  });
  if (!candidatos.length) return null;
  candidatos.sort((a, b) => a.fila - b.fila || (a.tipo === 'NV' ? -1 : 1));
  return candidatos[0];
}

/** URL de una celda con =HYPERLINK("url";"texto") o con la URL escrita. */
function urlDeCelda_(formula, valor) {
  const f = String(formula || '');
  const m = f.match(/HYPERLINK\(\s*"([^"]+)"/i);
  if (m) return m[1];
  const v = String(valor || '').trim();
  return /^https?:\/\//i.test(v) ? v : '';
}

function idDriveDeUrl_(url) {
  const m = String(url || '').match(/(?:\/d\/|[?&]id=)([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : '';
}

function textoCelda_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
  return String(v == null ? '' : v).trim();
}

function carpetaFotos_() {
  const parentFolder = DriveApp.getFolderById(DRIVE_PARENT_FOLDER_ID);
  const it = parentFolder.getFoldersByName(DRIVE_SUB_FOLDER_NAME);
  if (!it.hasNext()) throw new Error(`La subcarpeta "${DRIVE_SUB_FOLDER_NAME}" no existe.`);
  return it.next();
}

/** Guarda una foto en "Fotos NV" y devuelve el archivo. Mismo formato de nombre de siempre. */
function guardarFoto_(carpeta, foto, numero, etiqueta, tipo, sello) {
  if (!foto || !foto.base64Data) throw new Error('Foto sin datos.');
  const bytes = Utilities.base64Decode(foto.base64Data);
  if (!bytes || !bytes.length) throw new Error('La foto llegó vacía.');
  const nombreOriginal = String(foto.fileName || 'foto.jpg');
  const extension = nombreOriginal.includes('.') ? nombreOriginal.split('.').pop().toLowerCase() : 'jpg';
  const mime = foto.mimeType || 'image/jpeg';
  const blob = Utilities.newBlob(bytes, mime, nombreOriginal);
  const label = String(etiqueta).replace(/[^a-zA-Z0-9]/g, '_');
  const id = String(numero).replace(/[^a-zA-Z0-9-]/g, '_');
  return carpeta.createFile(blob).setName(`${tipo}_${id}_${label}_${sello}.${extension}`);
}

function selloTiempo_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
}

function etiquetaHipervinculo_(columna) {
  const c = String(columna);
  if (c === FOTO_ENTREGA_1_COL) return 'Foto Ent 1';
  if (c === FOTO_ENTREGA_2_COL) return 'Foto Ent 2';
  if (c === FOTO_ENTREGA_3_COL) return 'Foto Ent 3';
  return c.replace(' Link', '').replace(/Foto /gi, 'F');
}

function enviarAPapelera_(archivos) {
  archivos.forEach(a => { try { a.setTrashed(true); } catch (e) {} });
}


// ===================================================================
// ACCIONES DE LA PÁGINA DE GITHUB
// ===================================================================

/** Datos del registro y sus fotos actuales (solo lectura). */
function buscarRegistro(numero) {
  try {
    if (!String(numero || '').trim()) return { success: false, message: 'Ingresa un número de NV o de pedido.' };
    const sheet = hojaRegistros_();
    const headers = encabezados_(sheet);
    const encontrado = buscarFila_(sheet, headers, numero);
    if (!encontrado) return { success: false, message: `No se encontró ningún registro con el número "${String(numero).trim()}".` };

    const rango = sheet.getRange(encontrado.fila, 1, 1, headers.length);
    const valores = rango.getValues()[0];
    const formulas = rango.getFormulas()[0];
    const dato = (nombres) => {
      const i = indiceColumna_(headers, nombres);
      return i === -1 ? '' : textoCelda_(valores[i]);
    };

    const fotos = {};
    COLUMNAS_FOTO.forEach(col => {
      const i = headers.indexOf(col);
      if (i === -1) return;
      const url = urlDeCelda_(formulas[i], valores[i]);
      fotos[col] = url ? { url: url, id: idDriveDeUrl_(url) } : null;
    });

    const iEntregado = headers.indexOf(ENTREGADO_POR_COL);
    const entregadoPor = iEntregado === -1 ? '' : textoCelda_(valores[iEntregado]);
    return {
      success: true,
      data: {
        numero: encontrado.numero,
        tipo: encontrado.tipo === 'NV' ? 'Numero NV' : 'Numero NV 2',
        fila: encontrado.fila,
        fecha: textoCelda_(valores[0]),
        origen: dato(ORIGEN_COL_NAMES),
        vendedor: dato(VENDEDOR_COL_NAMES),
        cliente: dato(CLIENTE_COL_NAMES),
        armadoPor: dato(ARMADO_POR_COL_NAMES),
        tipoEnvio: dato(TIPO_ENVIO_COL_NAMES),
        courier: dato(COURIER_COL_NAMES),
        yaEntregado: Boolean(entregadoPor),
        entregadoPor: entregadoPor,
        recibidoPor: dato([RECIBIDO_POR_COL]),
        entregadoEl: dato([FECHA_ENTREGA_COL]),
        columnasDisponibles: COLUMNAS_FOTO.filter(c => headers.indexOf(c) !== -1),
        fotos: fotos
      }
    };
  } catch (e) {
    Logger.log("ERROR en buscarRegistro: " + e + "\n" + e.stack);
    return { success: false, message: 'Error del servidor al buscar: ' + e.message };
  }
}

/**
 * Sube varias fotos de una vez. fotos = [{ columna, fileName, mimeType, base64Data }].
 * Primero guarda los archivos (lo lento) y después, con candado, vuelve a buscar la
 * fila por el número y escribe los enlaces.
 */
function actualizarFotos(numero, fotos) {
  const lista = Array.isArray(fotos) ? fotos.filter(f => f && f.base64Data) : [];
  if (!String(numero || '').trim()) return { success: false, message: 'Falta el número del registro.' };
  if (!lista.length) return { success: false, message: 'No llegó ninguna foto.' };
  const columnas = lista.map(f => f.columna);
  const invalida = columnas.find(c => COLUMNAS_FOTO.indexOf(c) === -1);
  if (invalida) return { success: false, message: `Columna no permitida: "${invalida}".` };
  const repetida = columnas.find((c, i) => columnas.indexOf(c) !== i);
  if (repetida) return { success: false, message: `Hay dos fotos para la misma columna: "${repetida}".` };

  const guardados = [];
  try {
    const sheet = hojaRegistros_();
    const headers = encabezados_(sheet);
    const previo = buscarFila_(sheet, headers, numero);
    if (!previo) return { success: false, message: `No se encontró ningún registro con el número "${String(numero).trim()}".` };

    const carpeta = carpetaFotos_();
    const sello = selloTiempo_();
    lista.forEach(f => {
      const archivo = guardarFoto_(carpeta, f, previo.numero, f.columna, previo.tipo, sello);
      guardados.push({ columna: f.columna, archivo: archivo });
    });

    const candado = LockService.getScriptLock();
    candado.waitLock(30000);
    try {
      const actual = buscarFila_(sheet, headers, numero);
      if (!actual) {
        enviarAPapelera_(guardados.map(g => g.archivo));
        return { success: false, message: 'El registro ya no aparece en el log. No se guardó nada.' };
      }
      guardados.forEach(g => {
        const col = headers.indexOf(g.columna);
        if (col === -1) throw new Error(`Columna "${g.columna}" no encontrada.`);
        sheet.getRange(actual.fila, col + 1)
          .setFormula(`=HYPERLINK("${g.archivo.getUrl()}";"${etiquetaHipervinculo_(g.columna)}")`);
      });
      SpreadsheetApp.flush();
      return {
        success: true,
        message: `✅ ${guardados.length} foto(s) guardada(s) en el registro ${actual.numero}.`,
        columnas: guardados.map(g => g.columna)
      };
    } finally {
      candado.releaseLock();
    }
  } catch (e) {
    enviarAPapelera_(guardados.map(g => g.archivo));
    Logger.log("ERROR en actualizarFotos: " + e + "\n" + e.stack);
    return { success: false, message: 'Error al guardar las fotos: ' + e.message };
  }
}

/**
 * Registra la entrega. body = { numero, entregadoPor, recibidoPor, fotos: [{fileName, mimeType, base64Data}] }
 * (hasta 3 fotos; la primera es obligatoria).
 */
function registrarEntrega(body) {
  const numero = String((body && body.numero) || '').trim();
  const entregadoPor = String((body && body.entregadoPor) || '').trim();
  const recibidoPor = String((body && body.recibidoPor) || '').trim();
  const fotos = (Array.isArray(body && body.fotos) ? body.fotos : []).filter(f => f && f.base64Data).slice(0, 3);
  if (!numero) return { success: false, message: 'Falta el número del pedido.' };
  if (!entregadoPor || !recibidoPor) return { success: false, message: 'Completa quién entrega y quién recibe.' };
  if (!fotos.length) return { success: false, message: 'La foto 1 de la entrega es obligatoria.' };

  const guardados = [];
  try {
    const sheet = hojaRegistros_();
    const headers = encabezados_(sheet);
    const col = {
      entregadoPor: headers.indexOf(ENTREGADO_POR_COL),
      recibidoPor: headers.indexOf(RECIBIDO_POR_COL),
      fecha: headers.indexOf(FECHA_ENTREGA_COL),
      fotos: [FOTO_ENTREGA_1_COL, FOTO_ENTREGA_2_COL, FOTO_ENTREGA_3_COL].map(c => headers.indexOf(c))
    };
    if (col.entregadoPor === -1 || col.recibidoPor === -1 || col.fecha === -1 || col.fotos.some(i => i === -1))
      throw new Error('Faltan columnas de entrega en la hoja.');

    const previo = buscarFila_(sheet, headers, numero);
    if (!previo) return { success: false, message: `No se encontró ningún pedido con el número "${numero}".` };
    const yaPrevio = String(sheet.getRange(previo.fila, col.entregadoPor + 1).getValue()).trim();
    if (yaPrevio) return { success: false, message: `Este pedido ya fue entregado por: ${yaPrevio}` };

    const carpeta = carpetaFotos_();
    const sello = selloTiempo_();
    fotos.forEach((f, i) => guardados.push(guardarFoto_(carpeta, f, previo.numero, `Entrega${i + 1}`, 'ENT', sello)));

    const candado = LockService.getScriptLock();
    candado.waitLock(30000);
    try {
      const actual = buscarFila_(sheet, headers, numero);
      if (!actual) {
        enviarAPapelera_(guardados);
        return { success: false, message: 'El pedido ya no aparece en el log. No se guardó nada.' };
      }
      const ya = String(sheet.getRange(actual.fila, col.entregadoPor + 1).getValue()).trim();
      if (ya) {
        enviarAPapelera_(guardados);
        return { success: false, message: `Este pedido ya fue entregado por: ${ya}` };
      }
      sheet.getRange(actual.fila, col.entregadoPor + 1).setValue(entregadoPor);
      sheet.getRange(actual.fila, col.recibidoPor + 1).setValue(recibidoPor);
      sheet.getRange(actual.fila, col.fecha + 1).setValue(new Date());
      guardados.forEach((archivo, i) => {
        sheet.getRange(actual.fila, col.fotos[i] + 1)
          .setFormula(`=HYPERLINK("${archivo.getUrl()}";"Foto Ent ${i + 1}")`);
      });
      SpreadsheetApp.flush();
      return { success: true, message: `✅ Entrega del pedido ${actual.numero} registrada.` };
    } finally {
      candado.releaseLock();
    }
  } catch (e) {
    enviarAPapelera_(guardados);
    Logger.log("ERROR en registrarEntrega: " + e + "\n" + e.stack);
    return { success: false, message: 'Error del servidor al guardar la entrega: ' + e.message };
  }
}


// ===================================================================
// FUNCIONES DE LA PÁGINA ANTIGUA (Index.html) — corregidas en v4.0
// ===================================================================

function processPhotoUpdate(formData) {
  try {
    const searchId = String(formData.searchId || '').trim();
    const targetPhotoColumn = formData.photoColumn;
    const fileInfo = formData.fileInput;
    if (!searchId) return { success: false, message: "Ingresa un ID para buscar." };
    if (!targetPhotoColumn) return { success: false, message: "Selecciona la columna de foto." };
    if (!fileInfo || !fileInfo.base64Data) return { success: false, message: "Selecciona un archivo." };
    const r = actualizarFotos(searchId, [{
      columna: targetPhotoColumn, fileName: fileInfo.fileName, mimeType: fileInfo.mimeType, base64Data: fileInfo.base64Data
    }]);
    return { success: r.success, message: r.success ? `✅ Foto actualizada!\nRegistro: ${searchId}\nColumna: ${targetPhotoColumn}` : r.message };
  } catch (e) {
    Logger.log("ERROR en processPhotoUpdate: " + e);
    return { success: false, message: "Error procesando la actualización: " + e.toString() };
  }
}

function searchRecordForDelivery(searchId) {
  const r = buscarRegistro(searchId);
  if (!r.success) return r;
  const d = r.data;
  return {
    success: true,
    data: {
      rowIndex: d.fila,
      recordId: d.numero,
      recordType: d.tipo,
      cliente: d.cliente || 'N/A',
      armadoPor: d.armadoPor || 'N/A',
      yaEntregado: d.yaEntregado,
      entregadoPor: d.yaEntregado ? d.entregadoPor : null
    }
  };
}

/** La página antigua manda rowIndex: ya NO se usa; se busca por recordId al guardar. */
function processDeliveryUpdate(deliveryData) {
  return registrarEntrega({
    numero: deliveryData.recordId,
    entregadoPor: deliveryData.entregadoPor,
    recibidoPor: deliveryData.recibidoPor,
    fotos: deliveryData.photos
  });
}

/** Ejecutar a mano una vez si Google pide permisos nuevos. */
function probarPermisos() {
  Logger.log('Hoja: ' + hojaRegistros_().getName());
  Logger.log('Carpeta: ' + carpetaFotos_().getName());
  Logger.log('Versión: ' + VERSION_FOTOS_ENTREGAS);
}
