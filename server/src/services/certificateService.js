const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const AdmZip = require('adm-zip');
const { DOMParser, XMLSerializer } = require('@xmldom/xmldom');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');

const Evento = require('../models/Evento');
const Asistente = require('../models/Asistente');
const SystemSetting = require('../models/SystemSetting');
const { NIVELES_JERARQUICOS, VINCULACIONES } = require('../config/constants');
const { STORAGE_DIR } = require('./docxPdfService');

const execFileAsync = promisify(execFile);

const CERT_STORAGE_DIR = path.join(STORAGE_DIR, 'certificates');
const CERT_JOBS_DIR = path.join(STORAGE_DIR, 'cert_jobs');
const LOGO_ASSET_PATH = path.join(__dirname, '../../assets/logo-alcaldia-armenia.png');

// Evita ejecuciones concurrentes duplicadas sobre el mismo evento
const activeEventoJobs = new Set();

function ensureCertDirs() {
  fs.mkdirSync(CERT_STORAGE_DIR, { recursive: true });
  fs.mkdirSync(CERT_JOBS_DIR, { recursive: true });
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

function normalizeTagKey(rawKey) {
  return String(rawKey || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const MONTHS_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function formatDateLongEs(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const parts = String(yyyyMmDd).trim().split('-');
  if (parts.length === 3) {
    const year = parts[0];
    const monthIdx = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    if (monthIdx >= 0 && monthIdx < 12 && day > 0) {
      return `${day} de ${MONTHS_ES[monthIdx]} de ${year}`;
    }
  }
  return String(yyyyMmDd);
}

function formatDateShortEs(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const parts = String(yyyyMmDd).trim().split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return String(yyyyMmDd);
}

function getNivelLabel(code) {
  if (!code || code === 'NO_APLICA') return 'Participante';
  const found = NIVELES_JERARQUICOS.find((n) => n.codigo === code);
  if (found) return found.label;
  if (code === 'PONENTE') return 'Ponente';
  return String(code);
}

function getVinculacionLabel(code) {
  const found = VINCULACIONES.find((v) => v.codigo === code);
  return found ? found.label : String(code || '');
}

/**
 * Construye el diccionario de variables disponibles para un participante/ponente en un evento.
 */
function buildCertificateVariables(evento, asistente, settings) {
  const nivelLabel = getNivelLabel(asistente.nivelJerarquico);
  const isPonente = String(asistente.nivelJerarquico || '').toUpperCase() === 'PONENTE';
  const calidadLabel = isPonente ? 'Ponente' : 'Participante';
  const vinculacionLabel = getVinculacionLabel(asistente.vinculacion);
  const fechaLarga = formatDateLongEs(evento.fecha);
  const fechaCorta = formatDateShortEs(evento.fecha);
  const hashCorto = String(asistente.evidenceHashSha256 || '')
    .slice(0, 14)
    .toUpperCase();

  return {
    NOMBRE: asistente.nombresApellidos || '',
    NOMBRES: asistente.nombresApellidos || '',
    NOMBRE_COMPLETO: asistente.nombresApellidos || '',
    NOMBRES_Y_APELLIDOS: asistente.nombresApellidos || '',
    PARTICIPANTE: asistente.nombresApellidos || '',
    DOCUMENTO: asistente.identificacion || '',
    IDENTIFICACION: asistente.identificacion || '',
    CEDULA: asistente.identificacion || '',
    CC: asistente.identificacion || '',
    CORREO: asistente.correo || '',
    EMAIL: asistente.correo || '',
    TELEFONO: asistente.telefono || '',
    CELULAR: asistente.telefono || '',
    DEPENDENCIA: asistente.dependenciaTexto || '',
    VINCULACION: vinculacionLabel,
    NIVEL_JERARQUICO: nivelLabel,
    NIVEL: nivelLabel,
    CARGO: nivelLabel,
    CALIDAD: calidadLabel,
    ROL: nivelLabel,
    ACTIVIDAD: evento.actividad || '',
    CAPACITACION: evento.actividad || '',
    EVENTO: evento.actividad || '',
    CONVOCA: evento.convoca || '',
    DEPENDENCIA_CONVOCA:
      (evento.dependencia && evento.dependencia.nombre) || evento.convoca || '',
    FECHA: fechaLarga,
    FECHA_CORTA: fechaCorta,
    HORA: evento.hora || '',
    LUGAR: evento.lugar || '',
    ENTIDAD:
      (settings && settings.entidadNombre) ||
      'Alcaldía de Armenia',
    CODIGO_VERIFICACION: hashCorto,
    HASH_CORTO: hashCorto,
  };
}

/**
 * Reemplaza etiquetas {{VARIABLE}} en cualquier cadena de texto (asunto o cuerpo del correo).
 */
function interpolateTextTemplate(templateStr, variables) {
  return String(templateStr || '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (fullMatch, rawKey) => {
    const key = normalizeTagKey(rawKey);
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      return variables[key];
    }
    return fullMatch;
  });
}

function collectElementNodesByLocalName(root, localName, out = []) {
  if (!root || !root.childNodes) return out;
  for (let i = 0; i < root.childNodes.length; i += 1) {
    const node = root.childNodes[i];
    if (node.nodeType === 1) {
      if (node.localName === localName || node.nodeName === `w:${localName}`) {
        out.push(node);
      }
      collectElementNodesByLocalName(node, localName, out);
    }
  }
  return out;
}

function clearNodeChildren(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

/**
 * Reemplaza {{ETIQUETAS}} dentro de un documento XML de Word consolidando runs partidos (<w:t>)
 * pero preservando el estilo exacto (<w:rPr>: fuente, tamaño, color, negrita) de cada etiqueta.
 */
function replacePlaceholdersInWordXml(xmlString, variables) {
  const doc = new DOMParser().parseFromString(xmlString, 'text/xml');
  const paragraphs = collectElementNodesByLocalName(doc.documentElement, 'p');
  let modified = false;

  for (const p of paragraphs) {
    const tNodes = collectElementNodesByLocalName(p, 't');
    if (tNodes.length === 0) continue;

    const texts = tNodes.map((t) => t.textContent || '');
    const fullText = texts.join('');
    if (!fullText.includes('{{')) continue;

    const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
    const matches = [];
    let m;
    while ((m = regex.exec(fullText)) !== null) {
      const normKey = normalizeTagKey(m[1]);
      if (Object.prototype.hasOwnProperty.call(variables, normKey)) {
        matches.push({
          start: m.index,
          end: m.index + m[0].length,
          replacement: String(variables[normKey] ?? ''),
        });
      }
    }

    if (matches.length === 0) continue;
    modified = true;

    // Procesar de derecha a izquierda para no desplazar índices previos
    for (let idx = matches.length - 1; idx >= 0; idx -= 1) {
      const { start, end, replacement } = matches[idx];

      const cum = [0];
      for (let i = 0; i < texts.length; i += 1) {
        cum.push(cum[i] + texts[i].length);
      }

      let startIdx = 0;
      for (let i = 0; i < texts.length; i += 1) {
        if (cum[i] <= start && start < cum[i + 1]) {
          startIdx = i;
          break;
        }
      }

      let endIdx = startIdx;
      for (let i = startIdx; i < texts.length; i += 1) {
        if (cum[i] < end && end <= cum[i + 1]) {
          endIdx = i;
          break;
        }
      }

      const localStart = start - cum[startIdx];
      const localEnd = end - cum[endIdx];

      if (startIdx === endIdx) {
        texts[startIdx] =
          texts[startIdx].slice(0, localStart) + replacement + texts[startIdx].slice(localEnd);
      } else {
        const startTail = texts[startIdx].slice(localStart);
        // Si el primer nodo solo aportó llaves '{{' y el nombre de la etiqueta está en el siguiente run con formato propio
        if (/^\{+$/.test(startTail) && startIdx + 1 <= endIdx) {
          texts[startIdx] = texts[startIdx].slice(0, localStart);
          if (startIdx + 1 === endIdx) {
            texts[endIdx] = replacement + texts[endIdx].slice(localEnd);
          } else {
            texts[startIdx + 1] = replacement;
            for (let k = startIdx + 2; k < endIdx; k += 1) {
              texts[k] = '';
            }
            texts[endIdx] = texts[endIdx].slice(localEnd);
          }
        } else {
          texts[startIdx] = texts[startIdx].slice(0, localStart) + replacement;
          for (let k = startIdx + 1; k < endIdx; k += 1) {
            texts[k] = '';
          }
          texts[endIdx] = texts[endIdx].slice(localEnd);
        }
      }
    }

    for (let i = 0; i < tNodes.length; i += 1) {
      clearNodeChildren(tNodes[i]);
      tNodes[i].setAttribute('xml:space', 'preserve');
      if (texts[i]) {
        tNodes[i].appendChild(doc.createTextNode(texts[i]));
      }
    }
  }

  if (!modified) return xmlString;
  return new XMLSerializer().serializeToString(doc);
}

/**
 * Rellena una plantilla .docx con las variables de un participante/ponente.
 */
function fillCertificateDocxBuffer(templateBuffer, variables) {
  const zip = new AdmZip(templateBuffer);
  const entries = zip.getEntries();

  for (const entry of entries) {
    if (
      entry.entryName === 'word/document.xml' ||
      /^word\/header\d*\.xml$/.test(entry.entryName) ||
      /^word\/footer\d*\.xml$/.test(entry.entryName)
    ) {
      const xml = zip.readAsText(entry);
      const updated = replacePlaceholdersInWordXml(xml, variables);
      if (updated !== xml) {
        zip.updateFile(entry.entryName, Buffer.from(updated, 'utf8'));
      }
    }
  }

  return zip.toBuffer();
}

/**
 * Valida que un buffer corresponda a un archivo Word (.docx) válido e identifica las etiquetas {{...}} presentes.
 */
function inspectAndValidateCertificateDocx(buffer) {
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch (err) {
    throw new Error('El archivo subido no es un documento Word (.docx) válido.');
  }

  const docEntry = zip.getEntry('word/document.xml');
  if (!docEntry) {
    throw new Error('El archivo .docx no contiene una estructura de documento Word válida.');
  }

  const detected = new Set();
  for (const entry of zip.getEntries()) {
    if (
      entry.entryName === 'word/document.xml' ||
      /^word\/header\d*\.xml$/.test(entry.entryName) ||
      /^word\/footer\d*\.xml$/.test(entry.entryName)
    ) {
      const xml = zip.readAsText(entry);
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      const paragraphs = collectElementNodesByLocalName(doc.documentElement, 'p');
      for (const p of paragraphs) {
        const tNodes = collectElementNodesByLocalName(p, 't');
        const fullText = tNodes.map((t) => t.textContent || '').join('');
        const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
        let m;
        while ((m = regex.exec(fullText)) !== null) {
          detected.add(`{{${normalizeTagKey(m[1])}}}`);
        }
      }
    }
  }

  return {
    valid: true,
    placeholders: Array.from(detected),
  };
}

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Construye una plantilla Word (.docx) oficial descargable en orientación horizontal (Landscape),
 * con borde institucional Alcaldía de Armenia, logo oficial y todas las etiquetas listas para editar.
 */
function buildSampleCertificateDocxBuffer() {
  const zip = new AdmZip();
  const hasLogo = fs.existsSync(LOGO_ASSET_PATH);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${
    hasLogo
      ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo_armenia.png"/>'
      : ''
  }
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="es-CO"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
</w:styles>`;

  const logoParagraphXml = hasLogo
    ? `<w:p>
        <w:pPr><w:jc w:val="center"/><w:spacing w:before="40" w:after="120"/></w:pPr>
        <w:r>
          <w:drawing>
            <wp:inline distT="0" distB="0" distL="0" distR="0"
              xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
              xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
              xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"
              xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
              <wp:extent cx="960000" cy="960000"/>
              <wp:docPr id="1" name="LogoAlcaldiaArmenia"/>
              <wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
              <a:graphic>
                <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:pic>
                    <pic:nvPicPr>
                      <pic:cNvPr id="1" name="logo_armenia.png"/>
                      <pic:cNvPicPr/>
                    </pic:nvPicPr>
                    <pic:blipFill>
                      <a:blip r:embed="rIdLogo"/>
                      <a:stretch><a:fillRect/></a:stretch>
                    </pic:blipFill>
                    <pic:spPr>
                      <a:xfrm><a:off x="0" y="0"/><a:ext cx="960000" cy="960000"/></a:xfrm>
                      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                    </pic:spPr>
                  </pic:pic>
                </a:graphicData>
              </a:graphic>
            </wp:inline>
          </w:drawing>
        </w:r>
      </w:p>`
    : '';

  const pCenter = (text, { sz = 24, bold = false, color = '1E293B', before = 80, after = 80 } = {}) => `
    <w:p>
      <w:pPr>
        <w:jc w:val="center"/>
        <w:spacing w:before="${before}" w:after="${after}"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          ${bold ? '<w:b/>' : ''}
          <w:color w:val="${color}"/>
          <w:sz w:val="${sz}"/>
          <w:szCs w:val="${sz}"/>
        </w:rPr>
        <w:t xml:space="preserve">${xmlEscape(text)}</w:t>
      </w:r>
    </w:p>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${logoParagraphXml}
    ${pCenter('ALCALDÍA DE ARMENIA', { sz: 30, bold: true, color: '053826', before: 20, after: 20 })}
    ${pCenter('#ConMásOportunidades', { sz: 22, bold: true, color: '047E73', before: 0, after: 180 })}
    ${pCenter('CERTIFICADO DE ASISTENCIA Y PARTICIPACIÓN', { sz: 44, bold: true, color: '039042', before: 100, after: 180 })}
    ${pCenter('Hace constar que:', { sz: 24, bold: false, color: '475569', before: 40, after: 120 })}
    ${pCenter('{{NOMBRE}}', { sz: 42, bold: true, color: '0F172A', before: 60, after: 80 })}
    ${pCenter('Identificado(a) con documento de identidad N° {{DOCUMENTO}}', { sz: 24, bold: false, color: '334155', before: 20, after: 60 })}
    ${pCenter('Nivel Jerárquico / Rol: {{NIVEL_JERARQUICO}}   ·   Vinculación: {{VINCULACION}}', { sz: 23, bold: true, color: '047E73', before: 20, after: 160 })}
    ${pCenter('Participó en calidad de {{CALIDAD}} en la actividad institucional:', { sz: 24, bold: false, color: '475569', before: 40, after: 100 })}
    ${pCenter('«{{ACTIVIDAD}}»', { sz: 34, bold: true, color: '053826', before: 40, after: 140 })}
    ${pCenter('Convocada por {{CONVOCA}}, realizada el día {{FECHA}} ({{HORA}}) en {{LUGAR}}.', { sz: 23, bold: false, color: '334155', before: 20, after: 60 })}
    ${pCenter('Dependencia / Entidad del asistente: {{DEPENDENCIA}}', { sz: 21, bold: false, color: '475569', before: 20, after: 220 })}
    ${pCenter('_______________________________', { sz: 22, bold: true, color: '039042', before: 120, after: 30 })}
    ${pCenter('{{CONVOCA}} · Alcaldía de Armenia', { sz: 21, bold: true, color: '053826', before: 0, after: 60 })}
    ${pCenter('Evidencia electrónica verificada · Código SHA-256: {{CODIGO_VERIFICACION}}', { sz: 17, bold: false, color: '64748B', before: 60, after: 0 })}
    <w:sectPr>
      <w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/>
      <w:pgMar w:top="1000" w:right="1150" w:bottom="1000" w:left="1150" w:header="500" w:footer="500" w:gutter="0"/>
      <w:pgBorders w:offsetFrom="page">
        <w:top w:val="double" w:sz="18" w:space="24" w:color="039042"/>
        <w:left w:val="double" w:sz="18" w:space="24" w:color="039042"/>
        <w:bottom w:val="double" w:sz="18" w:space="24" w:color="047E73"/>
        <w:right w:val="double" w:sz="18" w:space="24" w:color="047E73"/>
      </w:pgBorders>
    </w:sectPr>
  </w:body>
</w:document>`;

  zip.addFile('[Content_Types].xml', Buffer.from(contentTypesXml, 'utf8'));
  zip.addFile('_rels/.rels', Buffer.from(rootRelsXml, 'utf8'));
  zip.addFile('word/_rels/document.xml.rels', Buffer.from(docRelsXml, 'utf8'));
  zip.addFile('word/styles.xml', Buffer.from(stylesXml, 'utf8'));
  zip.addFile('word/document.xml', Buffer.from(documentXml, 'utf8'));
  if (hasLogo) {
    zip.addFile('word/media/logo_armenia.png', fs.readFileSync(LOGO_ASSET_PATH));
  }

  return zip.toBuffer();
}

/**
 * Fallback en PDFKit por si se ejecuta en un equipo local Windows que no tenga LibreOffice instalado.
 * En Docker siempre utiliza LibreOffice headless respetando 100% la plantilla Word (.docx) subida por el Admin.
 */
function buildFallbackCertificatePdfBuffer(variables) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'LETTER',
        layout: 'landscape',
        margin: 46,
      });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const w = doc.page.width;
      const h = doc.page.height;

      doc.lineWidth(3).rect(24, 24, w - 48, h - 48).stroke('#039042');
      doc.lineWidth(1).rect(31, 31, w - 62, h - 62).stroke('#047e73');

      let y = 52;
      if (fs.existsSync(LOGO_ASSET_PATH)) {
        try {
          doc.image(LOGO_ASSET_PATH, w / 2 - 34, y, { width: 68, height: 68 });
          y += 76;
        } catch (_) {}
      }

      doc.font('Helvetica-Bold').fontSize(14).fillColor('#053826').text('ALCALDÍA DE ARMENIA', 50, y, {
        width: w - 100,
        align: 'center',
      });
      y += 18;
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#047e73').text('#ConMásOportunidades', 50, y, {
        width: w - 100,
        align: 'center',
      });
      y += 28;
      doc
        .font('Helvetica-Bold')
        .fontSize(22)
        .fillColor('#039042')
        .text('CERTIFICADO DE ASISTENCIA Y PARTICIPACIÓN', 50, y, {
          width: w - 100,
          align: 'center',
        });
      y += 38;
      doc.font('Helvetica').fontSize(12).fillColor('#475569').text('Hace constar que:', 50, y, {
        width: w - 100,
        align: 'center',
      });
      y += 24;
      doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f172a').text(variables.NOMBRE, 50, y, {
        width: w - 100,
        align: 'center',
      });
      y += 32;
      doc
        .font('Helvetica')
        .fontSize(12)
        .fillColor('#334155')
        .text(`Identificado(a) con documento de identidad N° ${variables.DOCUMENTO}`, 50, y, {
          width: w - 100,
          align: 'center',
        });
      y += 20;
      doc
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .fillColor('#047e73')
        .text(
          `Nivel Jerárquico / Rol: ${variables.NIVEL_JERARQUICO}   ·   Vinculación: ${variables.VINCULACION}`,
          50,
          y,
          { width: w - 100, align: 'center' }
        );
      y += 28;
      doc
        .font('Helvetica')
        .fontSize(12)
        .fillColor('#475569')
        .text(`Participó en calidad de ${variables.CALIDAD} en la actividad institucional:`, 50, y, {
          width: w - 100,
          align: 'center',
        });
      y += 22;
      doc
        .font('Helvetica-Bold')
        .fontSize(16)
        .fillColor('#053826')
        .text(`«${variables.ACTIVIDAD}»`, 65, y, {
          width: w - 130,
          align: 'center',
        });
      y += 36;
      doc
        .font('Helvetica')
        .fontSize(11)
        .fillColor('#334155')
        .text(
          `Convocada por ${variables.CONVOCA}, realizada el día ${variables.FECHA} (${variables.HORA}) en ${variables.LUGAR}.`,
          65,
          y,
          { width: w - 130, align: 'center' }
        );
      y += 20;
      doc
        .font('Helvetica')
        .fontSize(10.5)
        .fillColor('#475569')
        .text(`Dependencia / Entidad: ${variables.DEPENDENCIA}`, 65, y, {
          width: w - 130,
          align: 'center',
        });

      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#64748b')
        .text(
          `Evidencia electrónica verificada · Código SHA-256: ${variables.CODIGO_VERIFICACION}`,
          50,
          h - 54,
          { width: w - 100, align: 'center' }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Obtiene el Buffer de la plantilla .docx activa configurada por el Admin (o la plantilla base oficial si no se ha subido una).
 */
function resolveActiveCertificateTemplateBuffer(settings) {
  ensureCertDirs();
  const diskPath = path.join(CERT_STORAGE_DIR, 'plantilla_certificado_activa.docx');

  if (settings && settings.certTemplateBase64) {
    const buf = Buffer.from(settings.certTemplateBase64, 'base64');
    if (!fs.existsSync(diskPath)) {
      try {
        fs.writeFileSync(diskPath, buf);
      } catch (_) {}
    }
    return buf;
  }

  if (fs.existsSync(diskPath)) {
    return fs.readFileSync(diskPath);
  }

  return buildSampleCertificateDocxBuffer();
}

/**
 * Guarda en disco y valida la nueva plantilla .docx subida por el Admin.
 */
function saveUploadedCertificateTemplate(base64OrDataUrl) {
  ensureCertDirs();
  const cleanBase64 = String(base64OrDataUrl).includes(',')
    ? String(base64OrDataUrl).split(',').pop()
    : String(base64OrDataUrl);
  const buffer = Buffer.from(cleanBase64, 'base64');
  const inspection = inspectAndValidateCertificateDocx(buffer);
  const diskPath = path.join(CERT_STORAGE_DIR, 'plantilla_certificado_activa.docx');
  fs.writeFileSync(diskPath, buffer);
  return {
    cleanBase64,
    placeholders: inspection.placeholders,
  };
}

/**
 * Convierte un lote de archivos .docx a .pdf en una sola invocación rápida de LibreOffice headless.
 */
async function convertDocxBatchToPdfBuffers(items, jobDir) {
  const soffice = findLibreOfficeBinary();
  const pdfBuffers = new Map();

  if (soffice && items.length > 0) {
    const chunkSize = 20;
    for (let offset = 0; offset < items.length; offset += chunkSize) {
      const slice = items.slice(offset, offset + chunkSize);
      const docxPaths = [];

      for (const item of slice) {
        const docxPath = path.join(jobDir, `${item.key}.docx`);
        fs.writeFileSync(docxPath, item.docxBuffer);
        docxPaths.push(docxPath);
      }

      const profileDir = path.join(
        jobDir,
        `lo_prof_${offset}_${Math.random().toString(36).slice(2, 7)}`
      );
      const profileUri = `file:///${profileDir.replace(/\\/g, '/')}`;

      try {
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
            jobDir,
            ...docxPaths,
          ],
          { timeout: 120000 }
        );
      } catch (loErr) {
        console.warn('Error parcial en conversión LibreOffice de certificados:', loErr.message);
      } finally {
        fs.rmSync(profileDir, { recursive: true, force: true });
      }

      for (const item of slice) {
        const pdfPath = path.join(jobDir, `${item.key}.pdf`);
        if (fs.existsSync(pdfPath)) {
          pdfBuffers.set(item.key, fs.readFileSync(pdfPath));
        }
      }
    }
  }

  // Fallback individual si alguno no se convirtió por ausencia de LibreOffice
  for (const item of items) {
    if (!pdfBuffers.has(item.key)) {
      const fallbackBuf = await buildFallbackCertificatePdfBuffer(item.variables);
      pdfBuffers.set(item.key, fallbackBuf);
    }
  }

  return pdfBuffers;
}

/**
 * Crea el transporte Nodemailer exclusivo de la segunda cuenta SMTP de Certificados.
 */
function createCertificateTransporter(settings) {
  if (!settings.certSmtpHost || !settings.certSmtpUser || !settings.certSmtpPass) {
    throw new Error(
      'La cuenta SMTP exclusiva para Certificados no está configurada completa (Servidor, Usuario y Contraseña).'
    );
  }

  return nodemailer.createTransport({
    host: settings.certSmtpHost,
    port: Number(settings.certSmtpPort) || 587,
    secure: Boolean(settings.certSmtpSecure),
    auth: {
      user: settings.certSmtpUser,
      pass: settings.certSmtpPass,
    },
  });
}

function buildCertificateEmailHtml(bodyText, variables) {
  const paragraphsHtml = String(bodyText || '')
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? `<p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.6;">${xmlEscape(
            line
          )}</p>`
        : '<div style="height:6px;"></div>'
    )
    .join('');

  return `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:580px;margin:0 auto;background:#f5f8f6;padding:24px;border-radius:16px;border:1px solid #d5e5dc;">
    <div style="background:linear-gradient(135deg,#053826,#039042,#047e73);color:#ffffff;padding:20px 24px;border-radius:12px;">
      <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;opacity:0.92;">Alcaldía de Armenia · #ConMásOportunidades</div>
      <h2 style="margin:6px 0 0;font-size:19px;font-weight:700;">Certificado Oficial de Asistencia</h2>
    </div>
    <div style="background:#ffffff;padding:24px;border-radius:12px;margin-top:16px;border:1px solid #e2e8f0;">
      ${paragraphsHtml}
      <div style="background:#eefbf3;border-left:4px solid #039042;padding:12px 16px;border-radius:6px;margin-top:16px;">
        <div style="font-weight:700;color:#053826;font-size:13px;">${xmlEscape(
          variables.ACTIVIDAD
        )}</div>
        <div style="color:#475569;font-size:12px;margin-top:4px;">
          Participante: <strong>${xmlEscape(variables.NOMBRE)}</strong> · Nivel / Rol: <strong>${xmlEscape(
            variables.NIVEL_JERARQUICO
          )}</strong>
        </div>
        <div style="color:#64748b;font-size:12px;margin-top:2px;">
          Fecha: ${xmlEscape(variables.FECHA)} · Convoca: ${xmlEscape(variables.CONVOCA)}
        </div>
      </div>
    </div>
    <p style="margin:14px 0 0;color:#64748b;font-size:11px;text-align:center;">
      ${xmlEscape(variables.ENTIDAD)}
    </p>
  </div>`;
}

/**
 * Prueba la cuenta SMTP exclusiva de certificados y, si se indica un correo destino,
 * genera y adjunta un certificado PDF de prueba real usando la plantilla activa.
 */
async function sendTestCertificateSmtpEmail(settingsOverride, targetEmail, savedSettings) {
  const transporter = createCertificateTransporter(settingsOverride);
  await transporter.verify();

  if (!targetEmail) {
    return;
  }

  ensureCertDirs();
  const jobDir = path.join(CERT_JOBS_DIR, `test_${Date.now()}`);
  fs.mkdirSync(jobDir, { recursive: true });

  try {
    const templateBuffer = resolveActiveCertificateTemplateBuffer(savedSettings);
    const sampleEvento = {
      actividad: 'Capacitación Institucional de Prueba - Alcaldía de Armenia',
      convoca: 'Subdirección de Talento Humano',
      fecha: new Date().toISOString().slice(0, 10),
      hora: '09:00 AM',
      lugar: 'Auditorio CAM',
    };
    const sampleAsistente = {
      nombresApellidos: 'Participante De Prueba Institucional',
      identificacion: '1094900123',
      dependenciaTexto: 'Departamento Administrativo de TIC (SITE)',
      vinculacion: 'PLANTA',
      nivelJerarquico: 'PROFESIONAL',
      telefono: '3001234567',
      correo: targetEmail,
      evidenceHashSha256: 'A1B2C3D4E5F60718293A4B5C',
    };

    const variables = buildCertificateVariables(sampleEvento, sampleAsistente, savedSettings);
    const filledDocx = fillCertificateDocxBuffer(templateBuffer, variables);
    const pdfMap = await convertDocxBatchToPdfBuffers(
      [{ key: 'cert_prueba', docxBuffer: filledDocx, variables }],
      jobDir
    );
    const pdfBuffer = pdfMap.get('cert_prueba');

    const subjectTpl =
      settingsOverride.certEmailSubject ||
      (savedSettings && savedSettings.certEmailSubject) ||
      'Certificado de Asistencia - {{ACTIVIDAD}}';
    const bodyTpl =
      settingsOverride.certEmailBody ||
      (savedSettings && savedSettings.certEmailBody) ||
      'Cordial saludo, {{NOMBRE}}.\n\nAdjunto encontrará su certificado oficial.';

    await transporter.sendMail({
      from: settingsOverride.certSmtpFrom || settingsOverride.certSmtpUser,
      to: targetEmail,
      subject: `[PRUEBA] ${interpolateTextTemplate(subjectTpl, variables)}`,
      html: buildCertificateEmailHtml(interpolateTextTemplate(bodyTpl, variables), variables),
      attachments: [
        {
          filename: 'Certificado_Prueba_Alcaldia_Armenia.pdf',
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });
  } finally {
    fs.rmSync(jobDir, { recursive: true, force: true });
  }
}

/**
 * Genera los certificados PDF personalizados (participantes y ponentes) y los envía
 * al correo registrado en el evento / Excel usando la cuenta SMTP exclusiva de certificados.
 */
async function dispatchCertificatesForEvento(eventoId, { onlyPending = false } = {}) {
  const idStr = String(eventoId);
  if (activeEventoJobs.has(idStr)) {
    return { alreadyRunning: true };
  }

  activeEventoJobs.add(idStr);
  ensureCertDirs();
  const jobDir = path.join(CERT_JOBS_DIR, `ev_${idStr}_${Date.now()}`);
  fs.mkdirSync(jobDir, { recursive: true });

  try {
    const [evento, settings, allAsistentes] = await Promise.all([
      Evento.findById(eventoId).populate('dependencia'),
      SystemSetting.getMain(),
      Asistente.find({ evento: eventoId }).sort({ orden: 1 }),
    ]);

    if (!evento) {
      throw new Error('Evento no encontrado.');
    }

    const targets = allAsistentes.filter((a) => {
      const hasValidEmail = a.correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.correo.trim());
      if (!hasValidEmail) return false;
      if (onlyPending && a.certSent) return false;
      return true;
    });

    if (targets.length === 0) {
      evento.certStatus = allAsistentes.length === 0 ? 'NO_ENVIADO' : 'COMPLETADO';
      evento.certLastError = '';
      await evento.save();
      return { sentCount: 0, failedCount: 0, total: 0 };
    }

    let transporter;
    try {
      transporter = createCertificateTransporter(settings);
    } catch (smtpCfgErr) {
      evento.certStatus = 'ERROR';
      evento.certLastError = smtpCfgErr.message;
      await evento.save();
      throw smtpCfgErr;
    }

    evento.certStatus = 'ENVIANDO';
    evento.certTotalCount = targets.length;
    evento.certSentCount = 0;
    evento.certFailedCount = 0;
    evento.certLastError = '';
    await evento.save();

    const templateBuffer = resolveActiveCertificateTemplateBuffer(settings);

    // 1. Rellenar .docx para cada destinatario
    const batchItems = targets.map((asistente, idx) => {
      const variables = buildCertificateVariables(evento, asistente, settings);
      const docxBuffer = fillCertificateDocxBuffer(templateBuffer, variables);
      return {
        key: `cert_${idx + 1}_${asistente._id}`,
        asistente,
        variables,
        docxBuffer,
      };
    });

    // 2. Convertir todos los .docx a .pdf en lote con LibreOffice
    const pdfMap = await convertDocxBatchToPdfBuffers(batchItems, jobDir);

    // 3. Enviar cada certificado PDF al correo correspondiente
    const subjectTpl = settings.certEmailSubject || 'Certificado de Asistencia - {{ACTIVIDAD}}';
    const bodyTpl =
      settings.certEmailBody ||
      'Cordial saludo, {{NOMBRE}}.\n\nAdjunto encontrará su certificado oficial de asistencia.';
    const fromAddr = settings.certSmtpFrom || settings.certSmtpUser;

    let sentCount = 0;
    let failedCount = 0;
    let lastErrorMsg = '';

    for (const item of batchItems) {
      const { asistente, variables, key } = item;
      const pdfBuffer = pdfMap.get(key);
      const safePerson = String(asistente.nombresApellidos || 'Participante')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);

      try {
        await transporter.sendMail({
          from: fromAddr,
          to: asistente.correo.trim(),
          subject: interpolateTextTemplate(subjectTpl, variables),
          html: buildCertificateEmailHtml(interpolateTextTemplate(bodyTpl, variables), variables),
          attachments: [
            {
              filename: `Certificado_${safePerson}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });

        asistente.certSent = true;
        asistente.certSentAt = new Date();
        asistente.certError = '';
        await asistente.save();
        sentCount += 1;
      } catch (mailErr) {
        failedCount += 1;
        lastErrorMsg = mailErr.message;
        asistente.certSent = false;
        asistente.certError = mailErr.message;
        await asistente.save();
      }

      evento.certSentCount = sentCount;
      evento.certFailedCount = failedCount;
      await evento.save();
    }

    evento.certLastSentAt = new Date();
    if (failedCount === 0) {
      evento.certStatus = 'COMPLETADO';
      evento.certLastError = '';
    } else if (sentCount > 0) {
      evento.certStatus = 'PARCIAL';
      evento.certLastError = `${failedCount} correo(s) no pudieron entregarse: ${lastErrorMsg}`;
    } else {
      evento.certStatus = 'ERROR';
      evento.certLastError = lastErrorMsg || 'Fallo al enviar los certificados por SMTP.';
    }
    await evento.save();

    return { sentCount, failedCount, total: targets.length };
  } finally {
    activeEventoJobs.delete(idStr);
    fs.rmSync(jobDir, { recursive: true, force: true });
  }
}

module.exports = {
  buildSampleCertificateDocxBuffer,
  resolveActiveCertificateTemplateBuffer,
  saveUploadedCertificateTemplate,
  inspectAndValidateCertificateDocx,
  fillCertificateDocxBuffer,
  buildCertificateVariables,
  sendTestCertificateSmtpEmail,
  dispatchCertificatesForEvento,
};
