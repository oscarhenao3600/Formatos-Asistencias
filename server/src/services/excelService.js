const ExcelJS = require('exceljs');
const {
  FORMAT_TYPES,
  FORMAT_METADATA,
  POBLACIONES,
  RANGOS_EDAD,
} = require('../config/constants');
const { stripDataUrlPrefix } = require('./docxPdfService');

function getPoblacionLabel(code) {
  const found = POBLACIONES.find((p) => Number(p.codigo) === Number(code));
  return found ? found.label : String(code);
}

function getEdadLabel(code) {
  const found = RANGOS_EDAD.find((r) => r.codigo === code);
  return found ? found.label : String(code);
}

async function buildExcelBuffer(evento, asistentes) {
  const tipo = evento.tipoFormato || FORMAT_TYPES.CAPACITACION;
  const meta = FORMAT_METADATA[tipo] || FORMAT_METADATA.CAPACITACION;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistema Control de Asistencia DAFI';
  workbook.created = new Date();

  // =========================================================================
  // HOJA 1: LISTADO OFICIAL CON FIRMAS INCRUSTADAS
  // =========================================================================
  const sheet = workbook.addWorksheet('Listado de Asistencia', {
    pageSetup: { paperSize: 5, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  const isCap = tipo === FORMAT_TYPES.CAPACITACION;
  const totalCols = isCap ? 13 : 12;

  // Encabezado institucional
  sheet.mergeCells(1, 1, 1, totalCols - 3);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `${meta.titulo.toUpperCase()} - Departamento Administrativo de Fortalecimiento Institucional`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

  sheet.mergeCells(1, totalCols - 2, 1, totalCols);
  const codeCell = sheet.getCell(1, totalCols - 2);
  codeCell.value = `Código: ${meta.codigo} | Versión: ${meta.version} | Vigencia: ${meta.fechaVigencia}`;
  codeCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  codeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  codeCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 28;

  // Metadatos del evento
  sheet.mergeCells(2, 1, 2, 6);
  sheet.getCell(2, 1).value = `Convoca: ${evento.convoca}`;
  sheet.mergeCells(2, 7, 2, 9);
  sheet.getCell(2, 7).value = `Fecha: ${evento.fecha}`;
  sheet.mergeCells(2, 10, 2, totalCols);
  sheet.getCell(2, 10).value = `Hora: ${evento.hora}`;

  sheet.mergeCells(3, 1, 3, 6);
  sheet.getCell(3, 1).value = `Actividad: ${evento.actividad}`;
  sheet.mergeCells(3, 7, 3, totalCols);
  sheet.getCell(3, 7).value = `Lugar: ${evento.lugar} | Estado: ${evento.estado}`;

  [2, 3].forEach((rNum) => {
    const r = sheet.getRow(rNum);
    r.height = 21;
    r.eachCell({ includeEmpty: true }, (c) => {
      c.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      c.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
      c.alignment = { vertical: 'middle', horizontal: 'left' };
    });
  });

  const headers = isCap
    ? [
        { header: 'N°', width: 6 },
        { header: 'Nombres y Apellidos', width: 30 },
        { header: 'Identificación', width: 16 },
        { header: 'Dependencia', width: 26 },
        { header: 'Población (Cód.)', width: 22 },
        { header: 'Rango Edad', width: 16 },
        { header: 'Vinculación', width: 15 },
        { header: 'Nivel Jerárquico', width: 18 },
        { header: 'Teléfono', width: 15 },
        { header: 'Correo Electrónico', width: 28 },
        { header: 'Autoriza Ley 1581', width: 15 },
        { header: 'Fecha/Hora Firma', width: 21 },
        { header: 'Firma Manuscrita', width: 24 },
      ]
    : [
        { header: 'N°', width: 6 },
        { header: 'Nombres y Apellidos', width: 30 },
        { header: 'Identificación', width: 16 },
        { header: 'Dependencia', width: 26 },
        { header: 'Población (Cód.)', width: 22 },
        { header: 'Rango Edad', width: 16 },
        { header: 'Vinculación', width: 15 },
        { header: 'Teléfono', width: 15 },
        { header: 'Correo Electrónico', width: 28 },
        { header: 'Autoriza Ley 1581', width: 15 },
        { header: 'Fecha/Hora Firma', width: 21 },
        { header: 'Firma Manuscrita', width: 24 },
      ];

  headers.forEach((h, i) => {
    sheet.getColumn(i + 1).width = h.width;
  });

  const headerRowIdx = 5;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.values = headers.map((h) => h.header);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  asistentes.forEach((a, idx) => {
    const rowIdx = headerRowIdx + 1 + idx;
    const signedDateStr = a.audit && a.audit.signedAt
      ? new Date(a.audit.signedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })
      : '';

    const rowValues = isCap
      ? [
          idx + 1,
          a.nombresApellidos,
          a.identificacion,
          a.dependenciaTexto,
          getPoblacionLabel(a.poblacion),
          getEdadLabel(a.rangoEdad),
          a.vinculacion,
          a.nivelJerarquico === 'NO_APLICA' ? 'No aplica' : a.nivelJerarquico,
          a.telefono,
          a.correo,
          a.autorizoDatos ? 'SI' : 'NO',
          signedDateStr,
          '',
        ]
      : [
          idx + 1,
          a.nombresApellidos,
          a.identificacion,
          a.dependenciaTexto,
          getPoblacionLabel(a.poblacion),
          getEdadLabel(a.rangoEdad),
          a.vinculacion,
          a.telefono,
          a.correo,
          a.autorizoDatos ? 'SI' : 'NO',
          signedDateStr,
          '',
        ];

    const row = sheet.getRow(rowIdx);
    row.values = rowValues;
    row.height = 38;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNumber === 2 || colNumber === 4 || colNumber === 10 ? 'left' : 'center',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });

    // Incrustar firma PNG en la última columna
    const pngBuf = stripDataUrlPrefix(a.firmaDataUrl);
    if (pngBuf && pngBuf.length > 0) {
      try {
        const imgId = workbook.addImage({
          buffer: pngBuf,
          extension: 'png',
        });
        const sigColZeroBased = totalCols - 1;
        sheet.addImage(imgId, {
          tl: { col: sigColZeroBased + 0.12, row: rowIdx - 1 + 0.12 },
          ext: { width: 135, height: 40 },
        });
      } catch (_) {
        row.getCell(totalCols).value = 'Firmado electrónicamente';
      }
    }
  });

  // =========================================================================
  // HOJA 2: EVIDENCIA JURÍDICA Y AUDITORÍA DE FIRMA ELECTRÓNICA
  // =========================================================================
  const auditSheet = workbook.addWorksheet('Auditoría Firma Electrónica');
  const auditCols = [
    { header: 'N°', key: 'n', width: 6 },
    { header: 'Nombres y Apellidos', key: 'nombre', width: 28 },
    { header: 'Identificación', key: 'id', width: 16 },
    { header: 'Correo Electrónico', key: 'correo', width: 28 },
    { header: 'OTP Correo Verificado', key: 'otp', width: 20 },
    { header: 'Timestamp Firma (America/Bogota)', key: 'ts', width: 25 },
    { header: 'Dirección IP', key: 'ip', width: 18 },
    { header: 'Hash SHA-256 de Integridad', key: 'hash', width: 66 },
    { header: 'Dispositivo / Navegador', key: 'ua', width: 42 },
    { header: 'Declaración Jurídica Aceptada', key: 'consent', width: 60 },
  ];
  auditSheet.columns = auditCols;

  const aHeader = auditSheet.getRow(1);
  aHeader.height = 25;
  aHeader.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  asistentes.forEach((a, idx) => {
    auditSheet.addRow({
      n: idx + 1,
      nombre: a.nombresApellidos,
      id: a.identificacion,
      correo: a.correo,
      otp: a.otpVerificado ? 'VERIFICADO (OTP)' : 'NO REQUERIDO',
      ts:
        a.audit && a.audit.signedAt
          ? new Date(a.audit.signedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })
          : '',
      ip: (a.audit && a.audit.ip) || '',
      hash: a.evidenceHashSha256,
      ua: (a.audit && a.audit.userAgent) || '',
      consent: a.textoConsentimiento,
    });
  });

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  buildExcelBuffer,
};
