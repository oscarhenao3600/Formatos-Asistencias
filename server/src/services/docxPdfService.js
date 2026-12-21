const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const AdmZip = require('adm-zip');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const PDFDocument = require('pdfkit');
const { FORMAT_TYPES, FORMAT_METADATA } = require('../config/constants');

const execFileAsync = promisify(execFile);

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const REL_PKG_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

const TEMPLATES_DIR = path.join(__dirname, '../../templates');
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(__dirname, '../../storage');
const GENERATED_DIR = path.join(STORAGE_DIR, 'generated');

function ensureStorageDirs() {
  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  fs.mkdirSync(path.join(STORAGE_DIR, 'signatures'), { recursive: true });
}

function formatDateSpanish(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const parts = String(yyyyMmDd).split('-');
  if (parts.length === 3) {
    return `${parts[2]} / ${parts[1]} / ${parts[0]}`;
  }
  return String(yyyyMmDd);
}

function stripDataUrlPrefix(dataUrl) {
  if (!dataUrl) return null;
  const match = String(dataUrl).match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/);
  return Buffer.from(match ? match[1] : dataUrl, 'base64');
}

function clearChildren(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

function findDirectChildren(parent, localName) {
  const out = [];
  if (!parent || !parent.childNodes) return out;
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1 && (child.localName === localName || child.nodeName === `w:${localName}`)) {
      out.push(child);
    }
  }
  return out;
}

function findFirstDescendant(parent, localName) {
  if (!parent || !parent.childNodes) return null;
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === 1) {
      if (child.localName === localName || child.nodeName === `w:${localName}`) {
        return child;
      }
      const nested = findFirstDescendant(child, localName);
      if (nested) return nested;
    }
  }
  return null;
}

function setHeaderCellLabelAndValue(doc, tc, labelText, valueText) {
  let p = findFirstDescendant(tc, 'p');
  if (!p) {
    p = doc.createElementNS(W_NS, 'w:p');
    tc.appendChild(p);
  }
  const existingPPr = findDirectChildren(p, 'pPr')[0];
  clearChildren(p);
  if (existingPPr) {
    p.appendChild(existingPPr);
  }

  // Run etiqueta en negrita
  const rLabel = doc.createElementNS(W_NS, 'w:r');
  const rPrLabel = doc.createElementNS(W_NS, 'w:rPr');
  rPrLabel.appendChild(doc.createElementNS(W_NS, 'w:b'));
  const color1 = doc.createElementNS(W_NS, 'w:color');
  color1.setAttribute('w:val', '000000');
  rPrLabel.appendChild(color1);
  const sz1 = doc.createElementNS(W_NS, 'w:sz');
  sz1.setAttribute('w:val', '20');
  rPrLabel.appendChild(sz1);
  rLabel.appendChild(rPrLabel);
  const tLabel = doc.createElementNS(W_NS, 'w:t');
  tLabel.setAttribute('xml:space', 'preserve');
  tLabel.appendChild(doc.createTextNode(`${labelText} `));
  rLabel.appendChild(tLabel);
  p.appendChild(rLabel);

  // Run valor normal
  const rVal = doc.createElementNS(W_NS, 'w:r');
  const rPrVal = doc.createElementNS(W_NS, 'w:rPr');
  const bOff = doc.createElementNS(W_NS, 'w:b');
  bOff.setAttribute('w:val', '0');
  rPrVal.appendChild(bOff);
  const color2 = doc.createElementNS(W_NS, 'w:color');
  color2.setAttribute('w:val', '000000');
  rPrVal.appendChild(color2);
  const sz2 = doc.createElementNS(W_NS, 'w:sz');
  sz2.setAttribute('w:val', '20');
  rPrVal.appendChild(sz2);
  rVal.appendChild(rPrVal);
  const tVal = doc.createElementNS(W_NS, 'w:t');
  tVal.setAttribute('xml:space', 'preserve');
  tVal.appendChild(doc.createTextNode(valueText || ''));
  rVal.appendChild(tVal);
  p.appendChild(rVal);
}

function setDataCellText(doc, tc, text, { align = 'center', bold = false, fontSizeHalfPt = '15' } = {}) {
  let p = findFirstDescendant(tc, 'p');
  if (!p) {
    p = doc.createElementNS(W_NS, 'w:p');
    tc.appendChild(p);
  }
  clearChildren(p);

  const pPr = doc.createElementNS(W_NS, 'w:pPr');
  const jc = doc.createElementNS(W_NS, 'w:jc');
  jc.setAttribute('w:val', align);
  pPr.appendChild(jc);
  const spacing = doc.createElementNS(W_NS, 'w:spacing');
  spacing.setAttribute('w:before', '0');
  spacing.setAttribute('w:after', '0');
  pPr.appendChild(spacing);
  p.appendChild(pPr);

  if (text !== undefined && text !== null && String(text) !== '') {
    const r = doc.createElementNS(W_NS, 'w:r');
    const rPr = doc.createElementNS(W_NS, 'w:rPr');
    if (bold) {
      rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
    }
    const sz = doc.createElementNS(W_NS, 'w:sz');
    sz.setAttribute('w:val', String(fontSizeHalfPt));
    rPr.appendChild(sz);
    const szCs = doc.createElementNS(W_NS, 'w:szCs');
    szCs.setAttribute('w:val', String(fontSizeHalfPt));
    rPr.appendChild(szCs);
    const color = doc.createElementNS(W_NS, 'w:color');
    color.setAttribute('w:val', '000000');
    rPr.appendChild(color);
    r.appendChild(rPr);

    const t = doc.createElementNS(W_NS, 'w:t');
    t.appendChild(doc.createTextNode(String(text)));
    r.appendChild(t);
    p.appendChild(r);
  }
}

function setDataCellSignatureDrawing(doc, tc, relId, docPrId, cx = 920000, cy = 290000) {
  let p = findFirstDescendant(tc, 'p');
  if (!p) {
    p = doc.createElementNS(W_NS, 'w:p');
    tc.appendChild(p);
  }
  clearChildren(p);

  const pPr = doc.createElementNS(W_NS, 'w:pPr');
  const jc = doc.createElementNS(W_NS, 'w:jc');
  jc.setAttribute('w:val', 'center');
  pPr.appendChild(jc);
  const spacing = doc.createElementNS(W_NS, 'w:spacing');
  spacing.setAttribute('w:before', '10');
  spacing.setAttribute('w:after', '10');
  pPr.appendChild(spacing);
  p.appendChild(pPr);

  const drawingXml = `
    <w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
         xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
         xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
         xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
         xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:effectExtent l="0" t="0" r="0" b="0"/>
          <wp:docPr id="${docPrId}" name="Firma_${docPrId}"/>
          <wp:cNvGraphicFramePr>
            <a:graphicFrameLocks noChangeAspect="1"/>
          </wp:cNvGraphicFramePr>
          <a:graphic>
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic>
                <pic:nvPicPr>
                  <pic:cNvPr id="${docPrId}" name="sig_${docPrId}.png"/>
                  <pic:cNvPicPr/>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="${relId}"/>
                  <a:stretch><a:fillRect/></a:stretch>
                </pic:blipFill>
                <pic:spPr>
                  <a:xfrm>
                    <a:off x="0" y="0"/>
                    <a:ext cx="${cx}" cy="${cy}"/>
                  </a:xfrm>
                  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>`;

  const fragDoc = new DOMParser().parseFromString(drawingXml, 'text/xml');
  const importedRun = doc.importNode(fragDoc.documentElement, true);
  p.appendChild(importedRun);
}

function ensureTblHeaderOnRow(doc, tr) {
  let trPr = findDirectChildren(tr, 'trPr')[0];
  if (!trPr) {
    trPr = doc.createElementNS(W_NS, 'w:trPr');
    tr.insertBefore(trPr, tr.firstChild);
  }
  const hasHeader = findDirectChildren(trPr, 'tblHeader').length > 0;
  if (!hasHeader) {
    trPr.appendChild(doc.createElementNS(W_NS, 'w:tblHeader'));
  }
}

function setRowMinHeightAndCantSplit(doc, tr, heightDxa = '460') {
  let trPr = findDirectChildren(tr, 'trPr')[0];
  if (!trPr) {
    trPr = doc.createElementNS(W_NS, 'w:trPr');
    tr.insertBefore(trPr, tr.firstChild);
  }
  const heights = findDirectChildren(trPr, 'trHeight');
  heights.forEach((h) => trPr.removeChild(h));

  const trHeight = doc.createElementNS(W_NS, 'w:trHeight');
  trHeight.setAttribute('w:val', String(heightDxa));
  trPr.appendChild(trHeight);

  if (findDirectChildren(trPr, 'cantSplit').length === 0) {
    trPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
  }
}

/**
 * Construye el Buffer .docx oficial a partir de la plantilla institucional y los asistentes firmantes.
 */
async function buildSignedDocxBuffer(evento, asistentes, dependenciaObj) {
  const tipo = evento.tipoFormato || FORMAT_TYPES.CAPACITACION;
  const meta = FORMAT_METADATA[tipo] || FORMAT_METADATA.CAPACITACION;
  const templatePath = path.join(TEMPLATES_DIR, meta.templateFile);

  if (!fs.existsSync(templatePath)) {
    throw new Error(`No se encontró la plantilla oficial: ${templatePath}`);
  }

  const zip = new AdmZip(templatePath);
  const serializer = new XMLSerializer();

  // 1. Corregir NUMPAGES en header1.xml de Capacitaciones para paginación multipágina exacta
  if (tipo === FORMAT_TYPES.CAPACITACION && zip.getEntry('word/header1.xml')) {
    let hdrXml = zip.readAsText('word/header1.xml');
    hdrXml = hdrXml.replace(
      /(<w:t xml:space="preserve"> de <\/w:t><\/w:r>)<w:r[^>]*><w:rPr><w:sz w:val="20"\/><\/w:rPr><w:t>1<\/w:t><\/w:r>/,
      '$1<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>' +
        '<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>' +
        '<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>' +
        '<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>1</w:t></w:r>' +
        '<w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>'
    );
    zip.updateFile('word/header1.xml', Buffer.from(hdrXml, 'utf8'));
  }

  // 2. Rellenar piso y correo institucional en footer2.xml de Uso General
  if (tipo === FORMAT_TYPES.USO_GENERAL && zip.getEntry('word/footer2.xml')) {
    let ftrXml = zip.readAsText('word/footer2.xml');
    const piso = (dependenciaObj && dependenciaObj.piso) || 'Principal';
    const correo = (dependenciaObj && dependenciaObj.correo) || 'subdirecciondafi@armenia.gov.co';
    ftrXml = ftrXml.replace('Piso __', `Piso ${piso}`);
    ftrXml = ftrXml.replace('__________@armenia.gov.co', correo);
    zip.updateFile('word/footer2.xml', Buffer.from(ftrXml, 'utf8'));
  }

  // 3. Asegurar ContentType PNG en [Content_Types].xml
  const ctXml = zip.readAsText('[Content_Types].xml');
  const ctDoc = new DOMParser().parseFromString(ctXml, 'text/xml');
  let hasPngDefault = false;
  const defaults = ctDoc.getElementsByTagName('Default');
  for (let i = 0; i < defaults.length; i++) {
    if ((defaults[i].getAttribute('Extension') || '').toLowerCase() === 'png') {
      hasPngDefault = true;
      break;
    }
  }
  if (!hasPngDefault) {
    const pngDef = ctDoc.createElementNS(CONTENT_TYPES_NS, 'Default');
    pngDef.setAttribute('Extension', 'png');
    pngDef.setAttribute('ContentType', 'image/png');
    ctDoc.documentElement.appendChild(pngDef);
    zip.updateFile('[Content_Types].xml', Buffer.from(serializer.serializeToString(ctDoc), 'utf8'));
  }

  // 4. Preparar relaciones para imágenes de firmas en word/_rels/document.xml.rels
  const relsXml = zip.readAsText('word/_rels/document.xml.rels');
  const relsDoc = new DOMParser().parseFromString(relsXml, 'text/xml');

  // 5. Editar word/document.xml
  const docXml = zip.readAsText('word/document.xml');
  const doc = new DOMParser().parseFromString(docXml, 'text/xml');
  const body = findFirstDescendant(doc.documentElement, 'body');
  const tables = findDirectChildren(body, 'tbl');

  if (tables.length < 2) {
    throw new Error('Estructura inesperada en plantilla DOCX: faltan tablas principales.');
  }

  // --- Tabla 0: Datos del encabezado del evento ---
  const tblHeaderInfo = tables[0];
  const headerRows = findDirectChildren(tblHeaderInfo, 'tr');
  // Row 0: [Convoca, Fecha]
  const r0Cells = findDirectChildren(headerRows[0], 'tc');
  setHeaderCellLabelAndValue(doc, r0Cells[0], 'Convoca:', evento.convoca);
  setHeaderCellLabelAndValue(doc, r0Cells[1], 'Fecha:', formatDateSpanish(evento.fecha));

  // Row 1: [Hora, Lugar]
  const r1Cells = findDirectChildren(headerRows[1], 'tc');
  setHeaderCellLabelAndValue(doc, r1Cells[0], 'Hora:', evento.hora);
  setHeaderCellLabelAndValue(doc, r1Cells[1], 'Lugar:', evento.lugar);

  // Row 2: [Actividad]
  const r2Cells = findDirectChildren(headerRows[2], 'tc');
  setHeaderCellLabelAndValue(doc, r2Cells[0], 'Actividad:', evento.actividad);

  // --- Tabla 1: Listado de asistentes ---
  const tblAttendees = tables[1];
  const attendeeRows = findDirectChildren(tblAttendees, 'tr');

  // Hacer que las dos filas de encabezado de columnas se repitan en cada página
  if (attendeeRows[0]) ensureTblHeaderOnRow(doc, attendeeRows[0]);
  if (attendeeRows[1]) ensureTblHeaderOnRow(doc, attendeeRows[1]);

  const prototypeRow = attendeeRows[2].cloneNode(true);
  // Eliminar todas las filas de datos vacías originales (índice >= 2)
  for (let i = 2; i < attendeeRows.length; i++) {
    tblAttendees.removeChild(attendeeRows[i]);
  }

  const minRows = Math.max(15, asistentes.length);
  for (let idx = 0; idx < minRows; idx++) {
    const row = prototypeRow.cloneNode(true);
    setRowMinHeightAndCantSplit(doc, row, '460');
    const cells = findDirectChildren(row, 'tc');
    const item = asistentes[idx];

    if (!item) {
      for (let c = 0; c < cells.length; c++) {
        setDataCellText(doc, cells[c], '');
      }
      tblAttendees.appendChild(row);
      continue;
    }

    // Guardar imagen PNG de la firma dentro del ZIP
    let sigRelId = null;
    const pngBuffer = stripDataUrlPrefix(item.firmaDataUrl);
    if (pngBuffer && pngBuffer.length > 0) {
      sigRelId = `rIdSig_${idx + 1}`;
      const mediaTarget = `media/sig_${idx + 1}.png`;
      zip.addFile(`word/${mediaTarget}`, pngBuffer);

      const relNode = relsDoc.createElementNS(REL_PKG_NS, 'Relationship');
      relNode.setAttribute('Id', sigRelId);
      relNode.setAttribute(
        'Type',
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image'
      );
      relNode.setAttribute('Target', mediaTarget);
      relsDoc.documentElement.appendChild(relNode);
    }

    if (tipo === FORMAT_TYPES.CAPACITACION) {
      // 16 columnas oficiales R-DF-PTH-149
      setDataCellText(doc, cells[0], item.nombresApellidos, { align: 'left', fontSizeHalfPt: '15' });
      setDataCellText(doc, cells[1], item.identificacion, { fontSizeHalfPt: '15' });
      setDataCellText(doc, cells[2], item.dependenciaTexto, { fontSizeHalfPt: '14' });
      setDataCellText(doc, cells[3], item.poblacion, { bold: true, fontSizeHalfPt: '16' });
      setDataCellText(doc, cells[4], item.rangoEdad, { bold: true, fontSizeHalfPt: '16' });
      setDataCellText(doc, cells[5], item.vinculacion === 'PLANTA' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[6], item.vinculacion === 'CONTRATO' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[7], item.nivelJerarquico === 'DIRECTIVO' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[8], item.nivelJerarquico === 'PROFESIONAL' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[9], item.nivelJerarquico === 'TECNICO' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[10], item.nivelJerarquico === 'ASISTENCIAL' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[11], item.telefono, { fontSizeHalfPt: '14' });
      setDataCellText(doc, cells[12], item.correo, { fontSizeHalfPt: '13' });
      if (sigRelId) {
        setDataCellSignatureDrawing(doc, cells[13], sigRelId, 1000 + idx, 920000, 290000);
      } else {
        setDataCellText(doc, cells[13], 'Firmado');
      }
      setDataCellText(doc, cells[14], item.autorizoDatos ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[15], !item.autorizoDatos ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
    } else {
      // 12 columnas oficiales R-DF-SGI-028 (Uso General)
      setDataCellText(doc, cells[0], item.nombresApellidos, { align: 'left', fontSizeHalfPt: '16' });
      setDataCellText(doc, cells[1], item.identificacion, { fontSizeHalfPt: '15' });
      setDataCellText(doc, cells[2], item.dependenciaTexto, { fontSizeHalfPt: '14' });
      setDataCellText(doc, cells[3], item.poblacion, { bold: true, fontSizeHalfPt: '16' });
      setDataCellText(doc, cells[4], item.rangoEdad, { bold: true, fontSizeHalfPt: '16' });
      setDataCellText(doc, cells[5], item.vinculacion === 'PLANTA' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[6], item.vinculacion === 'CONTRATO' ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[7], item.telefono, { fontSizeHalfPt: '15' });
      setDataCellText(doc, cells[8], item.correo, { fontSizeHalfPt: '14' });
      if (sigRelId) {
        setDataCellSignatureDrawing(doc, cells[9], sigRelId, 1000 + idx, 900000, 290000);
      } else {
        setDataCellText(doc, cells[9], 'Firmado');
      }
      setDataCellText(doc, cells[10], item.autorizoDatos ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
      setDataCellText(doc, cells[11], !item.autorizoDatos ? 'X' : '', {
        bold: true,
        fontSizeHalfPt: '16',
      });
    }

    tblAttendees.appendChild(row);
  }

  zip.updateFile(
    'word/_rels/document.xml.rels',
    Buffer.from(serializer.serializeToString(relsDoc), 'utf8')
  );
  zip.updateFile('word/document.xml', Buffer.from(serializer.serializeToString(doc), 'utf8'));

  return zip.toBuffer();
}

function findLibreOfficeBinary() {
  if (process.env.LIBREOFFICE_BIN && fs.existsSync(process.env.LIBREOFFICE_BIN)) {
    return process.env.LIBREOFFICE_BIN;
  }
  const candidates = [
    '/usr/bin/libreoffice',
    '/usr/bin/soffice',
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

/**
 * Fallback puro en Node.js con PDFKit por si se prueba localmente en Windows sin LibreOffice instalado.
 * En Docker siempre se usa LibreOffice headless para fidelidad 100% idéntica al DOCX oficial.
 */
function buildFallbackPdfBuffer(evento, asistentes) {
  return new Promise((resolve, reject) => {
    try {
      const tipo = evento.tipoFormato || FORMAT_TYPES.CAPACITACION;
      const meta = FORMAT_METADATA[tipo] || FORMAT_METADATA.CAPACITACION;
      const doc = new PDFDocument({
        size: 'LEGAL',
        layout: 'landscape',
        margin: 28,
      });
      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 56;

      const drawPageHeader = () => {
        const y0 = 28;
        doc.rect(28, y0, pageWidth, 52).stroke('#0f172a');
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a');
        doc.text(meta.titulo.toUpperCase(), 38, y0 + 8, { width: pageWidth - 180, align: 'center' });
        doc.font('Helvetica').fontSize(9);
        doc.text(
          'Departamento Administrativo de Fortalecimiento Institucional',
          38,
          y0 + 23,
          { width: pageWidth - 180, align: 'center' }
        );
        doc.text(meta.proceso, 38, y0 + 36, { width: pageWidth - 180, align: 'center' });

        const rightX = 28 + pageWidth - 165;
        doc.moveTo(rightX, y0).lineTo(rightX, y0 + 52).stroke('#0f172a');
        doc.fontSize(8).text(`Código: ${meta.codigo}`, rightX + 6, y0 + 7);
        doc.text(`Vigencia: ${meta.fechaVigencia}`, rightX + 6, y0 + 20);
        doc.text(`Versión: ${meta.version}`, rightX + 6, y0 + 33);

        // Datos del evento
        const infoY = y0 + 58;
        doc.rect(28, infoY, pageWidth, 42).stroke('#334155');
        doc.font('Helvetica-Bold').fontSize(8.5);
        doc.text(`Convoca: ${evento.convoca}`, 34, infoY + 6);
        doc.text(`Fecha: ${formatDateSpanish(evento.fecha)}`, pageWidth - 140, infoY + 6);
        doc.text(`Hora: ${evento.hora}`, 34, infoY + 18);
        doc.text(`Lugar: ${evento.lugar}`, 220, infoY + 18);
        doc.text(`Actividad: ${evento.actividad}`, 34, infoY + 30);
        return infoY + 48;
      };

      let curY = drawPageHeader();

      const cols =
        tipo === FORMAT_TYPES.CAPACITACION
          ? [
              { label: 'Nombres y Apellidos', w: 155 },
              { label: 'Identificación', w: 72 },
              { label: 'Dependencia', w: 95 },
              { label: 'Pob.', w: 28 },
              { label: 'Edad', w: 28 },
              { label: 'Vinc.', w: 48 },
              { label: 'Nivel Jerárq.', w: 68 },
              { label: 'Teléfono', w: 68 },
              { label: 'Correo Electrónico', w: 145 },
              { label: 'Firma', w: 105 },
              { label: 'Aut.', w: 32 },
            ]
          : [
              { label: 'Nombres y Apellidos', w: 180 },
              { label: 'Identificación', w: 80 },
              { label: 'Dependencia', w: 115 },
              { label: 'Pob.', w: 32 },
              { label: 'Edad', w: 32 },
              { label: 'Vinc.', w: 56 },
              { label: 'Teléfono', w: 78 },
              { label: 'Correo Electrónico', w: 155 },
              { label: 'Firma', w: 112 },
              { label: 'Aut.', w: 36 },
            ];

      const drawTableCols = (y) => {
        let x = 28;
        doc.font('Helvetica-Bold').fontSize(7.5);
        for (const c of cols) {
          doc.rect(x, y, c.w, 20).fillAndStroke('#e2e8f0', '#334155');
          doc.fillColor('#0f172a').text(c.label, x + 3, y + 6, { width: c.w - 6, align: 'center' });
          x += c.w;
        }
        return y + 20;
      };

      curY = drawTableCols(curY);
      const rowH = 28;
      const totalRows = Math.max(15, asistentes.length);

      for (let i = 0; i < totalRows; i++) {
        if (curY + rowH > doc.page.height - 46) {
          doc.addPage({ size: 'LEGAL', layout: 'landscape', margin: 28 });
          curY = drawPageHeader();
          curY = drawTableCols(curY);
        }
        const a = asistentes[i];
        const values =
          tipo === FORMAT_TYPES.CAPACITACION
            ? a
              ? [
                  a.nombresApellidos,
                  a.identificacion,
                  a.dependenciaTexto,
                  String(a.poblacion),
                  a.rangoEdad,
                  a.vinculacion === 'EXTERNO' ? '-' : a.vinculacion,
                  a.nivelJerarquico === 'NO_APLICA' ? '-' : a.nivelJerarquico,
                  a.telefono,
                  a.correo,
                  '__SIG__',
                  a.autorizoDatos ? 'SI' : 'NO',
                ]
              : Array(cols.length).fill('')
            : a
              ? [
                  a.nombresApellidos,
                  a.identificacion,
                  a.dependenciaTexto,
                  String(a.poblacion),
                  a.rangoEdad,
                  a.vinculacion === 'EXTERNO' ? '-' : a.vinculacion,
                  a.telefono,
                  a.correo,
                  '__SIG__',
                  a.autorizoDatos ? 'SI' : 'NO',
                ]
              : Array(cols.length).fill('');

        let x = 28;
        doc.font('Helvetica').fontSize(7.2).fillColor('#0f172a');
        for (let cIdx = 0; cIdx < cols.length; cIdx++) {
          const col = cols[cIdx];
          doc.rect(x, curY, col.w, rowH).stroke('#64748b');
          const val = values[cIdx];
          if (val === '__SIG__' && a && a.firmaDataUrl) {
            const buf = stripDataUrlPrefix(a.firmaDataUrl);
            if (buf) {
              try {
                doc.image(buf, x + 6, curY + 3, { fit: [col.w - 12, rowH - 6], align: 'center' });
              } catch (_) {
                doc.text('Firmado', x + 2, curY + 9, { width: col.w - 4, align: 'center' });
              }
            }
          } else if (val) {
            doc.text(String(val), x + 3, curY + 8, {
              width: col.w - 6,
              height: rowH - 6,
              align: cIdx === 0 ? 'left' : 'center',
            });
          }
          x += col.w;
        }
        curY += rowH;
      }

      doc.fontSize(7).fillColor('#475569').text(
        'LOS DATOS PROPORCIONADOS SERÁN TRATADOS DE ACUERDO CON LA POLÍTICA DE TRATAMIENTO DE DATOS PERSONALES Y A LA LEY 1581 DE 2012.',
        28,
        doc.page.height - 34,
        { width: pageWidth, align: 'center' }
      );
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Genera y persiste en disco tanto el .docx oficial firmado como el .pdf oficial firmado.
 */
async function generateOfficialDocuments(evento, asistentes, dependenciaObj) {
  ensureStorageDirs();

  const docxBuffer = await buildSignedDocxBuffer(evento, asistentes, dependenciaObj);
  const baseName = `${evento.slug}_${evento._id}`;
  const docxFilename = `${baseName}.docx`;
  const pdfFilename = `${baseName}.pdf`;
  const docxPath = path.join(GENERATED_DIR, docxFilename);
  const pdfPath = path.join(GENERATED_DIR, pdfFilename);

  fs.writeFileSync(docxPath, docxBuffer);

  const soffice = findLibreOfficeBinary();
  let convertedWithLibreOffice = false;

  if (soffice) {
    try {
      // Perfil temporal aislado para permitir conversiones simultáneas sin bloqueo de LibreOffice
      const userProfileDir = path.join(
        STORAGE_DIR,
        `lo_profile_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      );
      const profileUri = `file:///${userProfileDir.replace(/\\/g, '/')}`;
      await execFileAsync(
        soffice,
        [
          `-env:UserInstallation=${profileUri}`,
          '--headless',
          '--nologo',
          '--nofirststartwizard',
          '--convert-to',
          'pdf:writer_pdf_Export',
          '--outdir',
          GENERATED_DIR,
          docxPath,
        ],
        { timeout: 60000 }
      );
      fs.rmSync(userProfileDir, { recursive: true, force: true });
      if (fs.existsSync(pdfPath)) {
        convertedWithLibreOffice = true;
      }
    } catch (loErr) {
      console.warn('LibreOffice falló, usando generador PDF alternativo:', loErr.message);
    }
  }

  if (!convertedWithLibreOffice) {
    const fallbackPdf = await buildFallbackPdfBuffer(evento, asistentes);
    fs.writeFileSync(pdfPath, fallbackPdf);
  }

  const pdfBuffer = fs.readFileSync(pdfPath);
  const pdfHashSha256 = crypto.createHash('sha256').update(pdfBuffer).digest('hex');

  return {
    docxFilename,
    pdfFilename,
    docxPath,
    pdfPath,
    docxBuffer,
    pdfBuffer,
    pdfHashSha256,
    convertedWithLibreOffice,
  };
}

function getGeneratedFilePath(filename) {
  ensureStorageDirs();
  return path.join(GENERATED_DIR, path.basename(filename));
}

module.exports = {
  buildSignedDocxBuffer,
  generateOfficialDocuments,
  getGeneratedFilePath,
  stripDataUrlPrefix,
  STORAGE_DIR,
  GENERATED_DIR,
};
