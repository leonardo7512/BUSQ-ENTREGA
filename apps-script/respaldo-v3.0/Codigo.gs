// ===================================================================
// == SCRIPT INDEPENDIENTE - APLICACIÓN WEB PARA FOTOS Y ENTREGAS  ==
// == v3.0 - AÑADIDA FUNCIONALIDAD DE REGISTRO DE ENTREGAS        ==
// ===================================================================

// --- CONFIGURACIÓN PRINCIPAL ---
const SPREADSHEET_ID = '115hygvTHMNtF0KuQ3AcUgbhjA-WO1Nga3Kjra4wBZX0';
const SHEET_NAME = 'Registros';
const DRIVE_PARENT_FOLDER_ID = '1EzTOMUMHzwF2l_dzvh9XxJPXMsoqqRY6';
const DRIVE_SUB_FOLDER_NAME = 'Fotos NV';

// --- NOMBRES DE COLUMNAS CLAVE ---
// Estos son los nombres EXACTOS de las columnas en tu hoja
const NV_NUMERO_COL_NAME = "Numero NV";         // Columna B
const PEDIDO_NUMERO_COL_NAME = "Numero NV 2";   // Columna K
const CLIENTE_COL_NAME = "Cliente";             // Columna para mostrar en la info
const ARMADO_POR_COL_NAME = "Quien Armó";       // Columna para mostrar en la info

// --- NOMBRES DE COLUMNAS DE ENTREGA ---
const ENTREGADO_POR_COL = "ENTREGADO POR";
const RECIBIDO_POR_COL = "RECIBIDO POR";
const FECHA_ENTREGA_COL = "ENTREGADO EL";
const FOTO_ENTREGA_1_COL = "FOTO 1 ENTREG";
const FOTO_ENTREGA_2_COL = "FOTO 2 ENT";
const FOTO_ENTREGA_3_COL = "FOTO 3 ENT";


/**
 * Función principal para la Aplicación Web.
 */
function doGet(e) {
  Logger.log("Solicitud doGet recibida. Parámetros: " + JSON.stringify(e.parameter));
  let htmlOutput = HtmlService.createTemplateFromFile('Index') // Asegúrate que tu HTML se llame 'Index.html'
    .evaluate()
    .setTitle('Sistema de Fotos y Entregas v3.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  return htmlOutput;
}


function processPhotoUpdate(formData) {
  Logger.log("Iniciando processPhotoUpdate con formData: " + JSON.stringify(formData));
  try {
    const searchId = formData.searchId.trim();
    const targetPhotoColumn = formData.photoColumn;
    const fileInfo = formData.fileInput;

    if (!searchId) return { success: false, message: "Ingresa un ID para buscar." };
    if (!targetPhotoColumn) return { success: false, message: "Selecciona la columna de foto." };
    if (!fileInfo || !fileInfo.base64Data) return { success: false, message: "Selecciona un archivo." };

    Logger.log(`Buscando ID: "${searchId}", Columna Foto Objetivo: "${targetPhotoColumn}"`);

    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    if (!sheet) {
      Logger.log(`Error: Hoja "${SHEET_NAME}" no encontrada.`);
      return { success: false, message: `Hoja "${SHEET_NAME}" no encontrada.` };
    }

    const dataRange = sheet.getDataRange();
    const values = dataRange.getValues();
    const headers = values[0];

    const nvNumeroColIdx = headers.indexOf(NV_NUMERO_COL_NAME);
    const pedidoNumeroColIdx = headers.indexOf(PEDIDO_NUMERO_COL_NAME);
    const targetColIdx = headers.indexOf(targetPhotoColumn);

    if (targetColIdx === -1) {
      return { success: false, message: `Error: Columna de foto "${targetPhotoColumn}" no encontrada.` };
    }
    if (nvNumeroColIdx === -1 && pedidoNumeroColIdx === -1) {
      return { success: false, message: `Error: No se encontraron las columnas de búsqueda "Numero NV" o "Numero NV 2".` };
    }

    let rowIndexToUpdate = -1;
    let foundIdentifier = "";
    let recordTypeForFilename = "REG";
    const searchIdUpper = searchId.toUpperCase();

    for (let i = 1; i < values.length; i++) {
      const currentRow = values[i];
      let currentNvNum = (nvNumeroColIdx !== -1) ? String(currentRow[nvNumeroColIdx]).trim() : "";
      let currentPedidoNum = (pedidoNumeroColIdx !== -1) ? String(currentRow[pedidoNumeroColIdx]).trim() : "";
      
      if (currentNvNum === searchId || currentNvNum === searchIdUpper) {
        rowIndexToUpdate = i + 1; foundIdentifier = currentNvNum; recordTypeForFilename = "NV"; break;
      }
      if (currentPedidoNum === searchId || currentPedidoNum === searchIdUpper) {
        rowIndexToUpdate = i + 1; foundIdentifier = currentPedidoNum; recordTypeForFilename = "NV2"; break;
      }
    }

    if (rowIndexToUpdate === -1) {
      return { success: false, message: `Registro con ID "${searchId}" no encontrado.` };
    }

    Logger.log(`Registro encontrado. Actualizando fila: ${rowIndexToUpdate}`);
    
    const fileUrlOrError = savePhotoToDrive(fileInfo, searchId, targetPhotoColumn, recordTypeForFilename);
    if (!fileUrlOrError.startsWith("http")) {
      return { success: false, message: fileUrlOrError };
    }
    
    const hyperlinkLabel = targetPhotoColumn.replace(" Link", "").replace(/Foto /gi, "F");
    const formula = `=HYPERLINK("${fileUrlOrError}";"${hyperlinkLabel}")`;
    sheet.getRange(rowIndexToUpdate, targetColIdx + 1).setValue(formula);

    return { 
      success: true, 
      message: `✅ Foto actualizada!\nRegistro: ${foundIdentifier}\nColumna: ${targetPhotoColumn}\nFila: ${rowIndexToUpdate}` 
    };

  } catch (e) {
    Logger.log("ERROR en processPhotoUpdate: " + e.toString() + " Stack: " + e.stack);
    return { success: false, message: "Error procesando la actualización: " + e.toString() };
  }
}

function savePhotoToDrive(fileInfo, recordId, targetColumnName, recordType) {
  try {
    const parentFolder = DriveApp.getFolderById(DRIVE_PARENT_FOLDER_ID);
    let subFolder;
    const subFolderIter = parentFolder.getFoldersByName(DRIVE_SUB_FOLDER_NAME);

    if (subFolderIter.hasNext()) {
      subFolder = subFolderIter.next();
    } else {
      const errorMessage = `Error: La subcarpeta "${DRIVE_SUB_FOLDER_NAME}" no existe.`;
      Logger.log(errorMessage);
      return errorMessage;
    }

    const bytes = Utilities.base64Decode(fileInfo.base64Data);
    const blob = Utilities.newBlob(bytes, fileInfo.mimeType, fileInfo.fileName);
    
    const now = new Date();
    const timestamp = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyyMMdd_HHmmss");
    const label = targetColumnName.replace(/[^a-zA-Z0-9]/g, '_');
    const safeRecordId = String(recordId).replace(/[^a-zA-Z0-9-]/g, '_');
    const extension = fileInfo.fileName.includes('.') ? fileInfo.fileName.split('.').pop().toLowerCase() : 'jpg';
    
    const newFileName = `${recordType}_${safeRecordId}_${label}_${timestamp}.${extension}`;
    const driveFile = subFolder.createFile(blob).setName(newFileName);
    
    return driveFile.getUrl();

  } catch (e) {
    Logger.log("ERROR en savePhotoToDrive: " + e.toString());
    return "Error al guardar foto: " + e.toString();
  }
}


// =========================================================================
// == NUEVAS FUNCIONES PARA EL REGISTRO DE ENTREGAS                       ==
// =========================================================================

/**
 * Busca un registro por su ID para preparar la entrega.
 * Devuelve información del registro si lo encuentra.
 */
function searchRecordForDelivery(searchId) {
  Logger.log(`Buscando registro para entrega con ID: ${searchId}`);
  if (!searchId || searchId.trim() === "") {
    return { success: false, message: "Por favor, ingresa un ID para buscar." };
  }
  
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0];

    // Obtener índices de las columnas necesarias
    const nvNumeroColIdx = headers.indexOf(NV_NUMERO_COL_NAME);
    const pedidoNumeroColIdx = headers.indexOf(PEDIDO_NUMERO_COL_NAME);
    const clienteColIdx = headers.indexOf(CLIENTE_COL_NAME);
    const armadoPorColIdx = headers.indexOf(ARMADO_POR_COL_NAME);
    const entregadoPorColIdx = headers.indexOf(ENTREGADO_POR_COL);

    let foundRow = -1;
    let recordId = "";
    let recordType = "";

    // Buscar el registro
    for (let i = 1; i < data.length; i++) {
      let currentNvNum = (nvNumeroColIdx !== -1) ? String(data[i][nvNumeroColIdx]).trim() : "";
      let currentPedidoNum = (pedidoNumeroColIdx !== -1) ? String(data[i][pedidoNumeroColIdx]).trim() : "";

      if (currentNvNum.toUpperCase() === searchId.toUpperCase()) {
        foundRow = i; recordId = currentNvNum; recordType = "Numero NV"; break;
      }
      if (currentPedidoNum.toUpperCase() === searchId.toUpperCase()) {
        foundRow = i; recordId = currentPedidoNum; recordType = "Numero NV 2"; break;
      }
    }

    if (foundRow === -1) {
      return { success: false, message: `No se encontró ningún pedido con el ID "${searchId}".` };
    }
    
    const rowData = data[foundRow];
    const yaEntregado = rowData[entregadoPorColIdx] && String(rowData[entregadoPorColIdx]).trim() !== "";

    // Preparar datos para devolver al cliente
    const responseData = {
      rowIndex: foundRow + 1,
      recordId: recordId,
      recordType: recordType,
      cliente: clienteColIdx !== -1 ? rowData[clienteColIdx] : 'N/A',
      armadoPor: armadoPorColIdx !== -1 ? rowData[armadoPorColIdx] : 'N/A',
      yaEntregado: yaEntregado,
      entregadoPor: yaEntregado ? rowData[entregadoPorColIdx] : null
    };

    Logger.log("Registro encontrado para entrega: " + JSON.stringify(responseData));
    return { success: true, data: responseData };

  } catch (e) {
    Logger.log("ERROR en searchRecordForDelivery: " + e.toString());
    return { success: false, message: "Error del servidor al buscar: " + e.message };
  }
}

/**
 * Procesa la actualización de una entrega: guarda fotos y actualiza la hoja.
 */
function processDeliveryUpdate(deliveryData) {
  Logger.log("Procesando actualización de entrega: " + JSON.stringify({ ...deliveryData, photos: "..." }));
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    
    // Obtener los índices de las columnas a actualizar
    const colIndexes = {
      entregadoPor: headers.indexOf(ENTREGADO_POR_COL),
      recibidoPor: headers.indexOf(RECIBIDO_POR_COL),
      fechaEntrega: headers.indexOf(FECHA_ENTREGA_COL),
      foto1: headers.indexOf(FOTO_ENTREGA_1_COL),
      foto2: headers.indexOf(FOTO_ENTREGA_2_COL),
      foto3: headers.indexOf(FOTO_ENTREGA_3_COL)
    };
    
    // Validar que todas las columnas existan
    for (const key in colIndexes) {
      if (colIndexes[key] === -1) {
        throw new Error(`La columna para "${key}" no fue encontrada en la hoja.`);
      }
    }

    const rowIndex = deliveryData.rowIndex;
    
    // 1. Actualizar campos de texto
    sheet.getRange(rowIndex, colIndexes.entregadoPor + 1).setValue(deliveryData.entregadoPor);
    sheet.getRange(rowIndex, colIndexes.recibidoPor + 1).setValue(deliveryData.recibidoPor);
    
    // 2. Actualizar fecha de entrega
    const now = new Date();
    sheet.getRange(rowIndex, colIndexes.fechaEntrega + 1).setValue(now);
    
    // 3. Procesar y guardar fotos
    const photoColumnNames = [FOTO_ENTREGA_1_COL, FOTO_ENTREGA_2_COL, FOTO_ENTREGA_3_COL];
    const photoColumnIndexes = [colIndexes.foto1, colIndexes.foto2, colIndexes.foto3];

    deliveryData.photos.forEach((photo, index) => {
      if (photo) {
        const photoUrl = savePhotoToDrive(photo, deliveryData.recordId, `Entrega${index+1}`, "ENT");
        if (photoUrl.startsWith("http")) {
          const hyperlinkLabel = `Foto Ent ${index + 1}`;
          const formula = `=HYPERLINK("${photoUrl}"; "${hyperlinkLabel}")`;
          sheet.getRange(rowIndex, photoColumnIndexes[index] + 1).setValue(formula);
        } else {
          Logger.log(`Error guardando foto ${index+1}: ${photoUrl}`);
          // Opcional: podrías querer registrar este error en alguna celda de notas
        }
      }
    });

    return { success: true, message: `✅ ¡Entrega para el pedido ${deliveryData.recordId} registrada correctamente!` };
    
  } catch (e) {
    Logger.log("ERROR en processDeliveryUpdate: " + e.toString() + " Stack: " + e.stack);
    return { success: false, message: "Error del servidor al guardar la entrega: " + e.message };
  }
}
// =========================================================================
// == NUEVO: doPost para permitir actualizar fotos desde Scriptable (iPhone) ==
// == Agregado sin tocar ninguna función existente — solo reusa           ==
// == processPhotoUpdate() que ya funciona desde el HTML.                 ==
// =========================================================================
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);

    if (body.accion === 'actualizarFoto') {
      const formData = {
        searchId: body.numeroNV,
        photoColumn: body.columnaFoto, // ej: "Foto NV 1 Link"
        fileInput: {
          base64Data: body.photoInfo.base64Data,
          mimeType: body.photoInfo.mimeType,
          fileName: body.photoInfo.fileName
        }
      };
      const resultado = processPhotoUpdate(formData);
      return ContentService.createTextOutput(JSON.stringify({
        status: resultado.success ? 'success' : 'error',
        message: resultado.message
      })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: `Acción no reconocida: ${body.accion || '(sin especificar)'}`
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: `Error interno: ${err.message || err}`
    })).setMimeType(ContentService.MimeType.JSON);
  }
}