const fs = require('fs');
const { google } = require('googleapis');
const SystemSetting = require('../models/SystemSetting');
const { FORMAT_METADATA, FORMAT_TYPES } = require('../config/constants');

function buildGoogleClients(serviceAccountJsonStr) {
  if (!serviceAccountJsonStr) {
    throw new Error('No se ha configurado el JSON de Google Service Account.');
  }

  let credentials;
  try {
    credentials = JSON.parse(serviceAccountJsonStr);
  } catch (e) {
    throw new Error('El JSON de Google Service Account no tiene un formato válido.');
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: [
      'https://www.googleapis.com/auth/drive',
      'https://www.googleapis.com/auth/spreadsheets',
    ],
  });

  return {
    drive: google.drive({ version: 'v3', auth }),
    sheets: google.sheets({ version: 'v4', auth }),
    clientEmail: credentials.client_email,
  };
}

async function findOrCreateSubfolder(drive, parentFolderId, folderName) {
  const safeName = folderName.replace(/'/g, "\\'");
  const q = `'${parentFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and trashed = false`;
  const listRes = await drive.files.list({
    q,
    fields: 'files(id, name)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });

  if (listRes.data.files && listRes.data.files.length > 0) {
    return listRes.data.files[0].id;
  }

  const createRes = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentFolderId],
    },
    fields: 'id',
    supportsAllDrives: true,
  });

  return createRes.data.id;
}

/**
 * Crea la subcarpeta de la Dependencia y la Hoja de Cálculo en Google Drive al crear un evento.
 */
async function provisionGoogleSheetForEvento(evento, dependenciaObj) {
  const settings = await SystemSetting.getMain();
  if (!settings.googleEnabled || !settings.googleServiceAccountJson || !settings.googleRootFolderId) {
    return null;
  }

  const { drive, sheets } = buildGoogleClients(settings.googleServiceAccountJson);
  const depFolderName = (dependenciaObj && dependenciaObj.nombre) || evento.convoca || 'General';
  const depFolderId = await findOrCreateSubfolder(drive, settings.googleRootFolderId, depFolderName);

  const meta = FORMAT_METADATA[evento.tipoFormato] || FORMAT_METADATA.CAPACITACION;
  const sheetTitle = `[${evento.fecha}] ${evento.actividad} (${meta.codigo})`;

  const fileRes = await drive.files.create({
    requestBody: {
      name: sheetTitle,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [depFolderId],
    },
    fields: 'id, webViewLink',
    supportsAllDrives: true,
  });

  const spreadsheetId = fileRes.data.id;
  const webViewLink =
    fileRes.data.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;

  const isCap = evento.tipoFormato === FORMAT_TYPES.CAPACITACION;
  const headerCols = isCap
    ? [
        'N°',
        'Nombres y Apellidos',
        'Identificación',
        'Dependencia',
        'Población (1-8)',
        'Rango Edad (a-f)',
        'Vinculación',
        'Nivel Jerárquico',
        'Teléfono',
        'Correo Electrónico',
        'Autoriza Ley 1581',
        'OTP Verificado',
        'Fecha y Hora Firma',
        'Hash SHA-256 Firma',
      ]
    : [
        'N°',
        'Nombres y Apellidos',
        'Identificación',
        'Dependencia',
        'Población (1-8)',
        'Rango Edad (a-f)',
        'Vinculación',
        'Teléfono',
        'Correo Electrónico',
        'Autoriza Ley 1581',
        'OTP Verificado',
        'Fecha y Hora Firma',
        'Hash SHA-256 Firma',
      ];

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: 'A1',
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [
        [meta.titulo.toUpperCase(), '', '', `Código: ${meta.codigo}`, `Versión: ${meta.version}`],
        [`Convoca: ${evento.convoca}`, '', `Fecha: ${evento.fecha}`, `Hora: ${evento.hora}`, `Lugar: ${evento.lugar}`],
        [`Actividad: ${evento.actividad}`],
        [],
        headerCols,
      ],
    },
  });

  evento.googleFolderId = depFolderId;
  evento.googleSheetId = spreadsheetId;
  evento.googleSheetUrl = webViewLink;
  evento.googleSyncStatus = 'SINCRONIZADO';
  evento.googleLastError = '';
  await evento.save();

  return { spreadsheetId, webViewLink, depFolderId };
}

/**
 * Inserta una nueva fila en la Hoja de Cálculo de Google asociada al evento.
 */
async function appendAsistenteToGoogleSheet(evento, asistente) {
  const settings = await SystemSetting.getMain();
  if (!settings.googleEnabled || !settings.googleServiceAccountJson || !evento.googleSheetId) {
    return false;
  }

  const { sheets } = buildGoogleClients(settings.googleServiceAccountJson);
  const isCap = evento.tipoFormato === FORMAT_TYPES.CAPACITACION;
  const signedAtStr =
    asistente.audit && asistente.audit.signedAt
      ? new Date(asistente.audit.signedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })
      : new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' });

  const row = isCap
    ? [
        asistente.orden,
        asistente.nombresApellidos,
        asistente.identificacion,
        asistente.dependenciaTexto,
        asistente.poblacion,
        asistente.rangoEdad,
        asistente.vinculacion,
        asistente.nivelJerarquico,
        asistente.telefono,
        asistente.correo,
        asistente.autorizoDatos ? 'SI' : 'NO',
        asistente.otpVerificado ? 'SI' : 'NO',
        signedAtStr,
        asistente.evidenceHashSha256,
      ]
    : [
        asistente.orden,
        asistente.nombresApellidos,
        asistente.identificacion,
        asistente.dependenciaTexto,
        asistente.poblacion,
        asistente.rangoEdad,
        asistente.vinculacion,
        asistente.telefono,
        asistente.correo,
        asistente.autorizoDatos ? 'SI' : 'NO',
        asistente.otpVerificado ? 'SI' : 'NO',
        signedAtStr,
        asistente.evidenceHashSha256,
      ];

  await sheets.spreadsheets.values.append({
    spreadsheetId: evento.googleSheetId,
    range: 'A5',
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [row],
    },
  });

  asistente.googleSynced = true;
  asistente.googleSyncError = '';
  await asistente.save();
  return true;
}

/**
 * Sube el PDF oficial firmado a la carpeta de la Dependencia en Google Drive al cerrar el evento.
 */
async function uploadSignedPdfToGoogleDrive(evento, dependenciaObj, pdfPath) {
  const settings = await SystemSetting.getMain();
  if (!settings.googleEnabled || !settings.googleServiceAccountJson || !settings.googleRootFolderId) {
    return null;
  }

  const { drive } = buildGoogleClients(settings.googleServiceAccountJson);
  let folderId = evento.googleFolderId;
  if (!folderId) {
    const depName = (dependenciaObj && dependenciaObj.nombre) || evento.convoca || 'General';
    folderId = await findOrCreateSubfolder(drive, settings.googleRootFolderId, depName);
    evento.googleFolderId = folderId;
  }

  const meta = FORMAT_METADATA[evento.tipoFormato] || FORMAT_METADATA.CAPACITACION;
  const pdfDriveName = `FIRMADO_${evento.fecha}_${evento.actividad}_${meta.codigo}.pdf`;

  let resFile;
  if (evento.googlePdfFileId) {
    resFile = await drive.files.update({
      fileId: evento.googlePdfFileId,
      requestBody: { name: pdfDriveName },
      media: {
        mimeType: 'application/pdf',
        body: fs.createReadStream(pdfPath),
      },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    });
  } else {
    resFile = await drive.files.create({
      requestBody: {
        name: pdfDriveName,
        parents: [folderId],
      },
      media: {
        mimeType: 'application/pdf',
        body: fs.createReadStream(pdfPath),
      },
      fields: 'id, webViewLink',
      supportsAllDrives: true,
    });
  }

  evento.googlePdfFileId = resFile.data.id;
  evento.googlePdfUrl =
    resFile.data.webViewLink || `https://drive.google.com/file/d/${resFile.data.id}/view`;
  evento.googleSyncStatus = 'SINCRONIZADO';
  await evento.save();

  return { fileId: evento.googlePdfFileId, webViewLink: evento.googlePdfUrl };
}

async function testGoogleDriveConnection(serviceAccountJson, rootFolderId) {
  if (!rootFolderId) {
    throw new Error('Ingrese el ID de la carpeta raíz de Google Drive.');
  }
  const { drive, clientEmail } = buildGoogleClients(serviceAccountJson);
  const folder = await drive.files.get({
    fileId: rootFolderId,
    fields: 'id, name, capabilities',
    supportsAllDrives: true,
  });
  return {
    folderId: folder.data.id,
    folderName: folder.data.name,
    clientEmail,
  };
}

module.exports = {
  provisionGoogleSheetForEvento,
  appendAsistenteToGoogleSheet,
  uploadSignedPdfToGoogleDrive,
  testGoogleDriveConnection,
};
