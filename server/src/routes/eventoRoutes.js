const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const QRCode = require('qrcode');
const Evento = require('../models/Evento');
const Asistente = require('../models/Asistente');
const Dependencia = require('../models/Dependencia');
const OtpVerification = require('../models/OtpVerification');
const SystemSetting = require('../models/SystemSetting');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { ROLES, FORMAT_TYPES, FORMAT_METADATA } = require('../config/constants');
const {
  buildSignedDocxBuffer,
  generateOfficialDocuments,
  getGeneratedFilePath,
} = require('../services/docxPdfService');
const { buildExcelBuffer } = require('../services/excelService');
const {
  provisionGoogleSheetForEvento,
  uploadSignedPdfToGoogleDrive,
} = require('../services/googleDriveService');
const { dispatchCertificatesForEvento } = require('../services/certificateService');

const router = express.Router();

router.use(authenticate);

function generateUniqueSlug(actividad) {
  const clean = String(actividad || 'evento')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 26);
  const rand = crypto.randomBytes(3).toString('hex');
  return `${clean || 'asistencia'}-${rand}`;
}

function canManageEvento(user, evento) {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.FUNCIONARIO) {
    const ownerId =
      evento.createdBy && evento.createdBy._id
        ? evento.createdBy._id.toString()
        : evento.createdBy.toString();
    return ownerId === user._id.toString();
  }
  return false;
}

function canViewSignedPdf(user, evento) {
  if (canManageEvento(user, evento)) return true;
  if (user.role === ROLES.LECTOR) {
    if (evento.estado !== 'CERRADO' || !evento.signedPdfFilename) return false;
    if (user.globalReader) return true;
    if (!user.dependencia) return false;
    const userDepId = user.dependencia._id
      ? user.dependencia._id.toString()
      : user.dependencia.toString();
    const evDepId =
      evento.dependencia && evento.dependencia._id
        ? evento.dependencia._id.toString()
        : evento.dependencia.toString();
    return userDepId === evDepId;
  }
  return false;
}

// Catálogo de dependencias activas (para crear eventos y filtrar PDFs)
router.get('/dependencias', async (req, res) => {
  try {
    const filter = { activa: true };
    if (req.user.role === ROLES.LECTOR && !req.user.globalReader && req.user.dependencia) {
      filter._id = req.user.dependencia._id || req.user.dependencia;
    }
    const dependencias = await Dependencia.find(filter).sort({ nombre: 1 });
    return res.json({ dependencias });
  } catch (err) {
    return res.status(500).json({ message: 'Error cargando dependencias.' });
  }
});

// =========================================================================
// REPOSITORIO DE PDFS FIRMADOS CLASIFICADOS POR DEPENDENCIA (Lector & Admin)
// =========================================================================
router.get('/repositorio-pdfs', async (req, res) => {
  try {
    const query = {
      estado: 'CERRADO',
      signedPdfFilename: { $ne: '' },
    };

    if (req.user.role === ROLES.FUNCIONARIO) {
      query.createdBy = req.user._id;
    } else if (req.user.role === ROLES.LECTOR && !req.user.globalReader) {
      if (!req.user.dependencia) {
        return res.json({ dependencias: [], eventos: [] });
      }
      query.dependencia = req.user.dependencia._id || req.user.dependencia;
    }

    if (req.query.dependenciaId) {
      query.dependencia = req.query.dependenciaId;
    }
    if (req.query.tipoFormato) {
      query.tipoFormato = req.query.tipoFormato;
    }
    if (req.query.search) {
      const s = String(req.query.search).trim();
      query.$or = [
        { actividad: { $regex: s, $options: 'i' } },
        { convoca: { $regex: s, $options: 'i' } },
        { lugar: { $regex: s, $options: 'i' } },
      ];
    }

    const eventos = await Evento.find(query)
      .populate('dependencia')
      .populate('createdBy', 'fullName username')
      .populate('closedBy', 'fullName username')
      .sort({ fecha: -1, closedAt: -1 });

    // Agrupar resumen por dependencia para la vista de carpetas
    const groupedMap = new Map();
    for (const ev of eventos) {
      const depId = ev.dependencia ? ev.dependencia._id.toString() : 'sin-dependencia';
      const depNombre = ev.dependencia ? ev.dependencia.nombre : ev.convoca;
      const depCodigo = ev.dependencia ? ev.dependencia.codigo : '';
      if (!groupedMap.has(depId)) {
        groupedMap.set(depId, {
          id: depId,
          nombre: depNombre,
          codigo: depCodigo,
          totalDocumentos: 0,
          totalFirmas: 0,
        });
      }
      const g = groupedMap.get(depId);
      g.totalDocumentos += 1;
      g.totalFirmas += ev.totalAsistentes || 0;
    }

    return res.json({
      gruposDependencia: Array.from(groupedMap.values()).sort((a, b) =>
        a.nombre.localeCompare(b.nombre)
      ),
      eventos,
    });
  } catch (err) {
    console.error('Error en repositorio-pdfs:', err);
    return res.status(500).json({ message: 'Error consultando repositorio de PDFs firmados.' });
  }
});

// =========================================================================
// LISTAR EVENTOS (Admin ve todos; Funcionario solo los suyos)
// =========================================================================
router.get('/', authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO), async (req, res) => {
  try {
    const query = {};
    if (req.user.role === ROLES.FUNCIONARIO) {
      query.createdBy = req.user._id;
    }
    if (req.query.estado) {
      query.estado = req.query.estado;
    }
    if (req.query.tipoFormato) {
      query.tipoFormato = req.query.tipoFormato;
    }
    if (req.query.dependenciaId) {
      query.dependencia = req.query.dependenciaId;
    }
    if (req.query.search) {
      const s = String(req.query.search).trim();
      query.$or = [
        { actividad: { $regex: s, $options: 'i' } },
        { convoca: { $regex: s, $options: 'i' } },
        { slug: { $regex: s, $options: 'i' } },
      ];
    }

    const [eventos, settings] = await Promise.all([
      Evento.find(query)
        .populate('dependencia')
        .populate('createdBy', 'fullName username')
        .sort({ createdAt: -1 }),
      SystemSetting.getMain(),
    ]);

    return res.json({
      eventos,
      publicBaseUrl: settings.publicBaseUrl || '',
    });
  } catch (err) {
    return res.status(500).json({ message: 'Error listando capacitaciones y asistencias.' });
  }
});

// =========================================================================
// CREAR CAPACITACIÓN / ASISTENCIA USO GENERAL (Admin & Funcionario)
// =========================================================================
router.post('/', authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO), async (req, res) => {
  try {
    const {
      tipoFormato,
      actividad,
      convoca,
      dependenciaId,
      fecha,
      hora,
      lugar,
      descripcion,
      requireOtpOverride,
      cupoMaximo,
    } = req.body || {};

    if (!actividad || !dependenciaId || !fecha || !hora || !lugar) {
      return res.status(400).json({
        message: 'Actividad, Dependencia, Fecha, Hora y Lugar son campos obligatorios.',
      });
    }

    const dep = await Dependencia.findById(dependenciaId);
    if (!dep) {
      return res.status(404).json({ message: 'La dependencia seleccionada no existe.' });
    }

    const slug = generateUniqueSlug(actividad);
    const settings = await SystemSetting.getMain();

    const evento = await Evento.create({
      slug,
      tipoFormato: [FORMAT_TYPES.CAPACITACION, FORMAT_TYPES.USO_GENERAL].includes(tipoFormato)
        ? tipoFormato
        : FORMAT_TYPES.CAPACITACION,
      actividad: String(actividad).trim(),
      convoca: convoca && String(convoca).trim() ? String(convoca).trim() : dep.nombre,
      dependencia: dep._id,
      fecha: String(fecha).trim(),
      hora: String(hora).trim(),
      lugar: String(lugar).trim(),
      descripcion: descripcion ? String(descripcion).trim() : '',
      requireOtpOverride:
        requireOtpOverride === null || requireOtpOverride === undefined
          ? null
          : Boolean(requireOtpOverride),
      cupoMaximo: Number(cupoMaximo) > 0 ? Number(cupoMaximo) : 0,
      createdBy: req.user._id,
      googleSyncStatus: settings.googleEnabled ? 'PENDIENTE' : 'NO_CONFIGURADO',
    });

    // Provisionar Google Sheet en segundo plano (o inmediatamente si está activo)
    if (settings.googleEnabled) {
      provisionGoogleSheetForEvento(evento, dep).catch(async (gErr) => {
        console.warn('Error creando Google Sheet:', gErr.message);
        evento.googleSyncStatus = 'ERROR';
        evento.googleLastError = gErr.message;
        await evento.save();
      });
    }

    const populated = await Evento.findById(evento._id)
      .populate('dependencia')
      .populate('createdBy', 'fullName username');

    return res.status(201).json({ evento: populated });
  } catch (err) {
    console.error('Error creando evento:', err);
    return res.status(500).json({ message: 'Error creando el registro de actividad.' });
  }
});

// =========================================================================
// DETALLE DE UN EVENTO + ASISTENTES EN TIEMPO REAL
// =========================================================================
router.get('/:id', authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO), async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id)
      .populate('dependencia')
      .populate('createdBy', 'fullName username')
      .populate('closedBy', 'fullName username');

    if (!evento) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }
    if (!canManageEvento(req.user, evento)) {
      return res.status(403).json({
        message: 'Solo puede acceder a las capacitaciones o asistencias creadas por usted.',
      });
    }

    const [asistentes, settings] = await Promise.all([
      Asistente.find({ evento: evento._id }).sort({ orden: 1 }),
      SystemSetting.getMain(),
    ]);

    return res.json({
      evento,
      asistentes,
      formatMeta: FORMAT_METADATA[evento.tipoFormato],
      effectiveOtpRequired:
        evento.requireOtpOverride !== null ? evento.requireOtpOverride : settings.requireEmailOtp,
      publicBaseUrl: settings.publicBaseUrl || '',
      certEnabled: Boolean(settings.certEnabled),
    });
  } catch (err) {
    return res.status(500).json({ message: 'Error obteniendo detalles del evento.' });
  }
});

// =========================================================================
// EDITAR METADATOS DEL EVENTO (Mientras esté abierto, o Admin)
// =========================================================================
router.put('/:id', authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO), async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id);
    if (!evento) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }
    if (!canManageEvento(req.user, evento)) {
      return res.status(403).json({ message: 'Sin permiso sobre este evento.' });
    }
    if (evento.estado === 'CERRADO' && req.user.role !== ROLES.ADMIN) {
      return res
        .status(400)
        .json({ message: 'El evento ya fue cerrado y firmado. Solicite reapertura al Admin.' });
    }

    const { actividad, convoca, dependenciaId, fecha, hora, lugar, descripcion, cupoMaximo, requireOtpOverride } =
      req.body || {};

    if (dependenciaId) {
      const dep = await Dependencia.findById(dependenciaId);
      if (dep) evento.dependencia = dep._id;
    }
    if (actividad) evento.actividad = String(actividad).trim();
    if (convoca) evento.convoca = String(convoca).trim();
    if (fecha) evento.fecha = String(fecha).trim();
    if (hora) evento.hora = String(hora).trim();
    if (lugar) evento.lugar = String(lugar).trim();
    if (descripcion !== undefined) evento.descripcion = String(descripcion).trim();
    if (cupoMaximo !== undefined) evento.cupoMaximo = Number(cupoMaximo) || 0;
    if (requireOtpOverride !== undefined) {
      evento.requireOtpOverride = requireOtpOverride === null ? null : Boolean(requireOtpOverride);
    }

    await evento.save();
    const populated = await Evento.findById(evento._id)
      .populate('dependencia')
      .populate('createdBy', 'fullName username');

    return res.json({ evento: populated });
  } catch (err) {
    return res.status(500).json({ message: 'Error actualizando evento.' });
  }
});

// =========================================================================
// CERRAR / FINALIZAR EVENTO -> GENERA Y PUBLICA PDF OFICIAL FIRMADO + DRIVE
// =========================================================================
router.post('/:id/cerrar', authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO), async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id).populate('dependencia');
    if (!evento) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }
    if (!canManageEvento(req.user, evento)) {
      return res.status(403).json({ message: 'Sin permiso para cerrar este evento.' });
    }

    const [asistentes, settings] = await Promise.all([
      Asistente.find({ evento: evento._id }).sort({ orden: 1 }),
      SystemSetting.getMain(),
    ]);

    const generated = await generateOfficialDocuments(evento, asistentes, evento.dependencia);

    evento.estado = 'CERRADO';
    evento.closedBy = req.user._id;
    evento.closedAt = new Date();
    evento.totalAsistentes = asistentes.length;
    evento.signedDocxFilename = generated.docxFilename;
    evento.signedPdfFilename = generated.pdfFilename;
    evento.pdfGeneratedAt = new Date();
    evento.pdfHashSha256 = generated.pdfHashSha256;

    let certNotice = '';
    if (settings.certEnabled && asistentes.length > 0) {
      if (settings.certSmtpHost && settings.certSmtpUser && settings.certSmtpPass) {
        evento.certStatus = 'ENVIANDO';
        evento.certTotalCount = asistentes.length;
        evento.certSentCount = 0;
        evento.certFailedCount = 0;
        evento.certLastError = '';
        certNotice =
          ' Se inició el envío automático de certificados PDF al correo de cada participante y ponente.';
      } else {
        evento.certStatus = 'ERROR';
        evento.certLastError =
          'El envío de certificados está activado pero falta completar las credenciales SMTP de Certificados en Configuración.';
        certNotice =
          ' Atención: falta configurar las credenciales SMTP de Certificados en el panel Admin.';
      }
    }

    await evento.save();

    // Subir PDF oficial firmado a Google Drive en la carpeta de la Dependencia (si está activo)
    uploadSignedPdfToGoogleDrive(evento, evento.dependencia, generated.pdfPath).catch((err) => {
      console.warn('No se pudo subir PDF firmado a Google Drive:', err.message);
    });

    // Disparar generación de certificados Word -> PDF y envío por correo en segundo plano
    if (
      settings.certEnabled &&
      asistentes.length > 0 &&
      settings.certSmtpHost &&
      settings.certSmtpUser &&
      settings.certSmtpPass
    ) {
      dispatchCertificatesForEvento(evento._id, { onlyPending: false }).catch((certErr) => {
        console.error('Error enviando certificados al cerrar evento:', certErr.message);
      });
    }

    const populated = await Evento.findById(evento._id)
      .populate('dependencia')
      .populate('createdBy', 'fullName username')
      .populate('closedBy', 'fullName username');

    return res.json({
      message: `Evento cerrado y PDF oficial firmado generado correctamente.${certNotice}`,
      evento: populated,
    });
  } catch (err) {
    console.error('Error cerrando evento:', err);
    return res.status(500).json({ message: `Error generando PDF firmado: ${err.message}` });
  }
});

// Enviar o reenviar certificados PDF de un evento cerrado (Admin o Funcionario creador)
router.post(
  '/:id/enviar-certificados',
  authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO),
  async (req, res) => {
    try {
      const evento = await Evento.findById(req.params.id);
      if (!evento) {
        return res.status(404).json({ message: 'Evento no encontrado.' });
      }
      if (!canManageEvento(req.user, evento)) {
        return res.status(403).json({ message: 'Sin permiso sobre este evento.' });
      }

      const settings = await SystemSetting.getMain();
      if (!settings.certSmtpHost || !settings.certSmtpUser || !settings.certSmtpPass) {
        return res.status(400).json({
          message:
            'Primero configure la cuenta de correo SMTP exclusiva para Certificados en Configuración General.',
        });
      }

      const { onlyPending = false } = req.body || {};
      const count = await Asistente.countDocuments({ evento: evento._id });
      if (count === 0) {
        return res.status(400).json({
          message: 'Esta actividad no tiene participantes registrados para enviar certificados.',
        });
      }

      evento.certStatus = 'ENVIANDO';
      evento.certLastError = '';
      await evento.save();

      dispatchCertificatesForEvento(evento._id, { onlyPending: Boolean(onlyPending) }).catch(
        (err) => {
          console.error('Error en envío manual de certificados:', err.message);
        }
      );

      const populated = await Evento.findById(evento._id)
        .populate('dependencia')
        .populate('createdBy', 'fullName username')
        .populate('closedBy', 'fullName username');

      return res.json({
        message: 'Se inició la generación y envío de certificados PDF por correo electrónico.',
        evento: populated,
      });
    } catch (err) {
      return res.status(500).json({ message: 'Error iniciando envío de certificados.' });
    }
  }
);

// Reabrir evento (Solo Admin)
router.post('/:id/reabrir', authorizeRoles(ROLES.ADMIN), async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id);
    if (!evento) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }
    evento.estado = 'ABIERTO';
    await evento.save();
    return res.json({ message: 'Evento reabierto para recibir nuevas firmas.', evento });
  } catch (err) {
    return res.status(500).json({ message: 'Error reabriendo evento.' });
  }
});

// Eliminar capacitación / listado completo + sus firmas y archivos (Solo Admin)
router.delete('/:id', authorizeRoles(ROLES.ADMIN), async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id);
    if (!evento) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }

    if (evento.signedPdfFilename) {
      fs.rmSync(getGeneratedFilePath(evento.signedPdfFilename), { force: true });
    }
    if (evento.signedDocxFilename) {
      fs.rmSync(getGeneratedFilePath(evento.signedDocxFilename), { force: true });
    }

    await Promise.all([
      Asistente.deleteMany({ evento: evento._id }),
      OtpVerification.deleteMany({ evento: evento._id }),
      Evento.findByIdAndDelete(evento._id),
    ]);

    return res.json({ message: `Actividad "${evento.actividad}" eliminada permanentemente.` });
  } catch (err) {
    console.error('Error eliminando evento:', err);
    return res.status(500).json({ message: 'Error eliminando la actividad.' });
  }
});

// Eliminar un registro de asistente individual dentro de un evento (Solo Admin)
router.delete(
  '/:id/asistentes/:asistenteId',
  authorizeRoles(ROLES.ADMIN),
  async (req, res) => {
    try {
      const evento = await Evento.findById(req.params.id).populate('dependencia');
      if (!evento) {
        return res.status(404).json({ message: 'Evento no encontrado.' });
      }

      const deleted = await Asistente.findOneAndDelete({
        _id: req.params.asistenteId,
        evento: evento._id,
      });
      if (!deleted) {
        return res.status(404).json({ message: 'Participante no encontrado en este evento.' });
      }

      // Reordenar consecutivos 1..N y actualizar contador
      const restantes = await Asistente.find({ evento: evento._id }).sort({
        orden: 1,
        createdAt: 1,
      });
      for (let i = 0; i < restantes.length; i++) {
        if (restantes[i].orden !== i + 1) {
          restantes[i].orden = i + 1;
          await restantes[i].save();
        }
      }

      evento.totalAsistentes = restantes.length;

      // Si el evento ya estaba cerrado, regenerar automáticamente el PDF/DOCX firmado oficial
      if (evento.estado === 'CERRADO') {
        const gen = await generateOfficialDocuments(evento, restantes, evento.dependencia);
        evento.signedDocxFilename = gen.docxFilename;
        evento.signedPdfFilename = gen.pdfFilename;
        evento.pdfGeneratedAt = new Date();
        evento.pdfHashSha256 = gen.pdfHashSha256;
      }

      await evento.save();
      return res.json({
        message: `Registro de "${deleted.nombresApellidos}" eliminado correctamente.`,
      });
    } catch (err) {
      console.error('Error eliminando asistente:', err);
      return res.status(500).json({ message: 'Error eliminando el registro del participante.' });
    }
  }
);

// =========================================================================
// DESCARGAS Y VISUALIZACIÓN DE DOCUMENTOS (PDF, EXCEL, DOCX, QR)
// =========================================================================

// 1. PDF Oficial Firmado (Accesible por Admin, Funcionario dueño, y Lector si está CERRADO y en su dependencia)
router.get('/:id/download/pdf', async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id).populate('dependencia');
    if (!evento) {
      return res.status(404).json({ message: 'Evento no encontrado.' });
    }

    if (!canViewSignedPdf(req.user, evento)) {
      return res.status(403).json({
        message: 'No tiene permisos para visualizar o descargar este PDF.',
      });
    }

    let pdfPath = evento.signedPdfFilename
      ? getGeneratedFilePath(evento.signedPdfFilename)
      : '';

    // Si el evento sigue ABIERTO (vista previa parcial para Admin/Funcionario) o el archivo no está en caché, lo generamos al vuelo
    if (evento.estado === 'ABIERTO' || !pdfPath || !fs.existsSync(pdfPath)) {
      const asistentes = await Asistente.find({ evento: evento._id }).sort({ orden: 1 });
      const gen = await generateOfficialDocuments(evento, asistentes, evento.dependencia);
      pdfPath = gen.pdfPath;
      if (evento.estado === 'CERRADO') {
        evento.signedPdfFilename = gen.pdfFilename;
        evento.signedDocxFilename = gen.docxFilename;
        evento.pdfHashSha256 = gen.pdfHashSha256;
        await evento.save();
      }
    }

    const meta = FORMAT_METADATA[evento.tipoFormato] || FORMAT_METADATA.CAPACITACION;
    const safeTitle = evento.actividad.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 45);
    const downloadName = `${meta.codigo}_${evento.fecha}_${safeTitle}.pdf`;
    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${downloadName}"`);
    return fs.createReadStream(pdfPath).pipe(res);
  } catch (err) {
    console.error('Error descargando PDF:', err);
    return res.status(500).json({ message: 'Error generando el archivo PDF.' });
  }
});

// 2. Excel (.xlsx) con firmas incrustadas + hoja de auditoría jurídica (Solo Admin y Funcionario dueño)
router.get(
  '/:id/download/excel',
  authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO),
  async (req, res) => {
    try {
      const evento = await Evento.findById(req.params.id).populate('dependencia');
      if (!evento) {
        return res.status(404).json({ message: 'Evento no encontrado.' });
      }
      if (!canManageEvento(req.user, evento)) {
        return res.status(403).json({ message: 'Sin permiso para descargar este listado Excel.' });
      }

      const asistentes = await Asistente.find({ evento: evento._id }).sort({ orden: 1 });
      const buffer = await buildExcelBuffer(evento, asistentes);

      const meta = FORMAT_METADATA[evento.tipoFormato] || FORMAT_METADATA.CAPACITACION;
      const safeTitle = evento.actividad.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 45);
      const filename = `Asistencia_${meta.codigo}_${evento.fecha}_${safeTitle}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(Buffer.from(buffer));
    } catch (err) {
      console.error('Error generando Excel:', err);
      return res.status(500).json({ message: 'Error generando listado Excel.' });
    }
  }
);

// 3. Word Oficial (.docx) firmado (Solo Admin y Funcionario dueño)
router.get(
  '/:id/download/docx',
  authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO),
  async (req, res) => {
    try {
      const evento = await Evento.findById(req.params.id).populate('dependencia');
      if (!evento) {
        return res.status(404).json({ message: 'Evento no encontrado.' });
      }
      if (!canManageEvento(req.user, evento)) {
        return res.status(403).json({ message: 'Sin permiso para descargar este documento.' });
      }

      const asistentes = await Asistente.find({ evento: evento._id }).sort({ orden: 1 });
      const buffer = await buildSignedDocxBuffer(evento, asistentes, evento.dependencia);

      const meta = FORMAT_METADATA[evento.tipoFormato] || FORMAT_METADATA.CAPACITACION;
      const safeTitle = evento.actividad.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 45);
      const filename = `${meta.codigo}_${evento.fecha}_${safeTitle}.docx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(buffer);
    } catch (err) {
      console.error('Error generando DOCX:', err);
      return res.status(500).json({ message: 'Error generando documento Word oficial.' });
    }
  }
);

// 4. Imagen QR PNG en alta resolución para descargar
router.get('/:id/qr.png', authorizeRoles(ROLES.ADMIN, ROLES.FUNCIONARIO), async (req, res) => {
  try {
    const evento = await Evento.findById(req.params.id);
    if (!evento || !canManageEvento(req.user, evento)) {
      return res.status(404).json({ message: 'Evento no disponible.' });
    }
    const settings = await SystemSetting.getMain();
    const base =
      (req.query.origin ? String(req.query.origin) : '') ||
      settings.publicBaseUrl ||
      `${req.protocol}://${req.get('host')}`;
    const publicUrl = `${base.replace(/\/+$/, '')}/a/${evento.slug}`;

    const qrPng = await QRCode.toBuffer(publicUrl, {
      width: 640,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="QR_${evento.slug}.png"`);
    return res.send(qrPng);
  } catch (err) {
    return res.status(500).json({ message: 'Error generando imagen QR.' });
  }
});

module.exports = router;
