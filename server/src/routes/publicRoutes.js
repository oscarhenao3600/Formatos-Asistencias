const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const Evento = require('../models/Evento');
const Asistente = require('../models/Asistente');
const Dependencia = require('../models/Dependencia');
const OtpVerification = require('../models/OtpVerification');
const SystemSetting = require('../models/SystemSetting');
const {
  FORMAT_METADATA,
  FORMAT_TYPES,
  POBLACIONES,
  RANGOS_EDAD,
  VINCULACIONES,
  NIVELES_JERARQUICOS,
} = require('../config/constants');
const { sendOtpEmail } = require('../services/emailOtpService');
const { appendAsistenteToGoogleSheet } = require('../services/googleDriveService');

const router = express.Router();

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: { message: 'Demasiadas solicitudes de código desde esta IP. Intente en unos minutos.' },
});

const submitLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 60, // Permite que varias personas en una misma red WiFi institucional firmen sin bloqueo
  message: { message: 'Demasiados envíos simultáneos. Por favor intente nuevamente.' },
});

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return req.headers['x-real-ip'] || req.socket.remoteAddress || '';
}

// =========================================================================
// 1. CONSULTAR FORMULARIO PÚBLICO POR SLUG (/api/public/eventos/:slug)
// =========================================================================
router.get('/eventos/:slug', async (req, res) => {
  try {
    const evento = await Evento.findOne({ slug: req.params.slug }).populate('dependencia');
    if (!evento) {
      return res
        .status(404)
        .json({ message: 'El enlace de asistencia no existe o fue eliminado.' });
    }

    const [settings, dependencias] = await Promise.all([
      SystemSetting.getMain(),
      Dependencia.find({ activa: true }).select('nombre codigo').sort({ nombre: 1 }),
    ]);

    const requireOtp =
      evento.requireOtpOverride !== null ? evento.requireOtpOverride : settings.requireEmailOtp;

    const vinculacionesDisponibles =
      evento.tipoFormato === FORMAT_TYPES.CAPACITACION
        ? VINCULACIONES.filter((v) => v.codigo !== 'EXTERNO')
        : VINCULACIONES;

    return res.json({
      evento: {
        id: evento._id,
        slug: evento.slug,
        tipoFormato: evento.tipoFormato,
        formatMeta: FORMAT_METADATA[evento.tipoFormato],
        actividad: evento.actividad,
        convoca: evento.convoca,
        dependenciaNombre: evento.dependencia ? evento.dependencia.nombre : evento.convoca,
        fecha: evento.fecha,
        hora: evento.hora,
        lugar: evento.lugar,
        descripcion: evento.descripcion,
        estado: evento.estado,
        cupoMaximo: evento.cupoMaximo,
        totalAsistentes: evento.totalAsistentes,
      },
      config: {
        entidadNombre: settings.entidadNombre,
        requireOtp: Boolean(requireOtp),
        textoConsentimientoLegal: settings.textoConsentimientoLegal,
      },
      catalogos: {
        dependencias,
        poblaciones: POBLACIONES,
        rangosEdad: RANGOS_EDAD,
        vinculaciones: vinculacionesDisponibles,
        nivelesJerarquicos: NIVELES_JERARQUICOS,
      },
    });
  } catch (err) {
    console.error('Error cargando evento público:', err);
    return res.status(500).json({ message: 'Error cargando información del formulario.' });
  }
});

// =========================================================================
// 2. ENVIAR CÓDIGO OTP DE 6 DÍGITOS AL CORREO DEL ASISTENTE
// =========================================================================
router.post('/eventos/:slug/send-otp', otpLimiter, async (req, res) => {
  try {
    const { correo } = req.body || {};
    const cleanEmail = correo ? String(correo).trim().toLowerCase() : '';
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Ingrese un correo electrónico válido.' });
    }

    const evento = await Evento.findOne({ slug: req.params.slug });
    if (!evento || evento.estado !== 'ABIERTO') {
      return res.status(400).json({ message: 'Este formulario de asistencia ya está cerrado.' });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');

    await OtpVerification.deleteMany({ evento: evento._id, correo: cleanEmail });
    await OtpVerification.create({
      evento: evento._id,
      correo: cleanEmail,
      codeHash,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 min
    });

    await sendOtpEmail({
      to: cleanEmail,
      code,
      actividad: evento.actividad,
      convoca: evento.convoca,
    });

    return res.json({
      message: `Código de verificación enviado a ${cleanEmail}. Revise su bandeja de entrada o spam.`,
    });
  } catch (err) {
    console.error('Error enviando OTP:', err);
    return res.status(500).json({
      message: err.message || 'No fue posible enviar el código de verificación al correo.',
    });
  }
});

// =========================================================================
// 3. VERIFICAR CÓDIGO OTP DE 6 DÍGITOS
// =========================================================================
router.post('/eventos/:slug/verify-otp', async (req, res) => {
  try {
    const { correo, code } = req.body || {};
    const cleanEmail = correo ? String(correo).trim().toLowerCase() : '';
    const cleanCode = code ? String(code).trim() : '';

    if (!cleanEmail || !cleanCode) {
      return res.status(400).json({ message: 'Ingrese el correo y el código de 6 dígitos.' });
    }

    const evento = await Evento.findOne({ slug: req.params.slug });
    if (!evento) {
      return res.status(404).json({ message: 'Formulario no encontrado.' });
    }

    const record = await OtpVerification.findOne({
      evento: evento._id,
      correo: cleanEmail,
    }).sort({ createdAt: -1 });

    if (!record) {
      return res
        .status(400)
        .json({ message: 'No hay un código activo para este correo. Solicite uno nuevo.' });
    }
    if (record.expiresAt < new Date()) {
      return res.status(400).json({ message: 'El código ha expirado. Solicite uno nuevo.' });
    }
    if (record.attempts >= 5) {
      return res
        .status(400)
        .json({ message: 'Máximo de intentos superado. Solicite un nuevo código.' });
    }

    const inputHash = crypto.createHash('sha256').update(cleanCode).digest('hex');
    if (inputHash !== record.codeHash) {
      record.attempts += 1;
      await record.save();
      return res.status(400).json({ message: 'Código incorrecto. Verifique e intente de nuevo.' });
    }

    const verificationToken = crypto.randomBytes(24).toString('hex');
    record.verified = true;
    record.verificationToken = verificationToken;
    await record.save();

    return res.json({
      message: 'Correo verificado correctamente.',
      verificationToken,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Error verificando el código.' });
  }
});

// =========================================================================
// 4. REGISTRAR ASISTENCIA + FIRMA ELECTRÓNICA CON EVIDENCIA SHA-256
// =========================================================================
router.post('/eventos/:slug/registrar', submitLimiter, async (req, res) => {
  try {
    const evento = await Evento.findOne({ slug: req.params.slug });
    if (!evento) {
      return res.status(404).json({ message: 'El evento solicitado no existe.' });
    }
    if (evento.estado !== 'ABIERTO') {
      return res.status(400).json({
        message: 'Esta lista de asistencia ya fue cerrada y no admite nuevos registros.',
      });
    }

    if (evento.cupoMaximo > 0 && evento.totalAsistentes >= evento.cupoMaximo) {
      return res.status(400).json({
        message: 'Se ha alcanzado el cupo máximo configurado para esta actividad.',
      });
    }

    const settings = await SystemSetting.getMain();
    const requireOtp =
      evento.requireOtpOverride !== null ? evento.requireOtpOverride : settings.requireEmailOtp;

    const {
      nombresApellidos,
      identificacion,
      dependenciaTexto,
      poblacion,
      rangoEdad,
      vinculacion,
      nivelJerarquico,
      telefono,
      correo,
      autorizoDatos,
      consentimientoFirma,
      firmaDataUrl,
      otpVerificationToken,
    } = req.body || {};

    if (
      !nombresApellidos ||
      !identificacion ||
      !dependenciaTexto ||
      !poblacion ||
      !rangoEdad ||
      !vinculacion ||
      !telefono ||
      !correo
    ) {
      return res
        .status(400)
        .json({ message: 'Por favor complete todos los campos obligatorios del formato.' });
    }

    if (!consentimientoFirma) {
      return res.status(400).json({
        message:
          'Es obligatorio aceptar el consentimiento de validez jurídica de firma electrónica.',
      });
    }

    if (
      !firmaDataUrl ||
      !String(firmaDataUrl).startsWith('data:image/png;base64,') ||
      String(firmaDataUrl).length < 400
    ) {
      return res.status(400).json({
        message: 'Por favor dibuje su firma manuscrita en el recuadro antes de enviar.',
      });
    }

    const cleanId = String(identificacion).trim();
    const cleanEmail = String(correo).trim().toLowerCase();

    // Validar duplicado por identificación en este evento
    const duplicate = await Asistente.findOne({
      evento: evento._id,
      identificacion: cleanId,
    });
    if (duplicate) {
      return res.status(409).json({
        message: `El documento de identificación ${cleanId} ya registró su asistencia en esta actividad.`,
      });
    }

    // Validar OTP si está habilitado
    let otpVerificado = false;
    if (requireOtp) {
      if (!otpVerificationToken) {
        return res.status(400).json({
          message: 'Debe verificar su correo electrónico con el código OTP antes de firmar.',
        });
      }
      const otpRecord = await OtpVerification.findOne({
        evento: evento._id,
        correo: cleanEmail,
        verified: true,
        verificationToken: String(otpVerificationToken),
      });
      if (!otpRecord) {
        return res.status(400).json({
          message: 'La verificación de correo no coincide o expiró. Verifique su correo nuevamente.',
        });
      }
      otpVerificado = true;
    }

    // Reglas de Nivel Jerárquico según tipoFormato y vinculación
    let finalNivel = 'NO_APLICA';
    if (evento.tipoFormato === FORMAT_TYPES.CAPACITACION) {
      if (vinculacion === 'PLANTA') {
        if (
          !['DIRECTIVO', 'PROFESIONAL', 'TECNICO', 'ASISTENCIAL'].includes(nivelJerarquico)
        ) {
          return res.status(400).json({
            message: 'Para funcionarios de Planta es obligatorio seleccionar el Nivel Jerárquico.',
          });
        }
        finalNivel = nivelJerarquico;
      } else {
        // CONTRATO: permite cualquiera de los niveles o NO_APLICA
        finalNivel = ['DIRECTIVO', 'PROFESIONAL', 'TECNICO', 'ASISTENCIAL'].includes(
          nivelJerarquico
        )
          ? nivelJerarquico
          : 'NO_APLICA';
      }
    }

    const signedAt = new Date();
    const clientIp = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const consentText = settings.textoConsentimientoLegal;

    // Hash criptográfico SHA-256 sobre datos + timestamp + consentimiento + bytes de firma
    const canonicalPayload = JSON.stringify({
      eventoId: evento._id.toString(),
      actividad: evento.actividad,
      nombresApellidos: String(nombresApellidos).trim(),
      identificacion: cleanId,
      correo: cleanEmail,
      otpVerificado,
      autorizoDatos: Boolean(autorizoDatos),
      consentText,
      signedAt: signedAt.toISOString(),
      ip: clientIp,
      firmaDataUrl,
    });
    const evidenceHashSha256 = crypto
      .createHash('sha256')
      .update(canonicalPayload)
      .digest('hex');

    // Calcular orden consecutivo de manera atómica incrementando contador en Evento
    const updatedEvento = await Evento.findByIdAndUpdate(
      evento._id,
      { $inc: { totalAsistentes: 1 } },
      { new: true }
    );
    const orden = updatedEvento.totalAsistentes;

    const asistente = await Asistente.create({
      evento: evento._id,
      orden,
      nombresApellidos: String(nombresApellidos).trim(),
      identificacion: cleanId,
      dependenciaTexto: String(dependenciaTexto).trim(),
      poblacion: Number(poblacion),
      rangoEdad: String(rangoEdad).trim().toLowerCase(),
      vinculacion,
      nivelJerarquico: finalNivel,
      telefono: String(telefono).trim(),
      correo: cleanEmail,
      autorizoDatos: Boolean(autorizoDatos),
      consentimientoFirma: true,
      textoConsentimiento: consentText,
      firmaDataUrl,
      evidenceHashSha256,
      otpVerificado,
      audit: {
        ip: clientIp,
        userAgent,
        signedAt,
        timezone: 'America/Bogota',
      },
    });

    // Sincronizar fila hacia Google Sheets de forma asíncrona sin bloquear al asistente
    appendAsistenteToGoogleSheet(updatedEvento, asistente).catch(async (gErr) => {
      asistente.googleSyncError = gErr.message;
      await asistente.save().catch(() => {});
    });

    return res.status(201).json({
      message: '¡Asistencia y firma electrónica registradas exitosamente!',
      comprobante: {
        orden: asistente.orden,
        nombresApellidos: asistente.nombresApellidos,
        identificacion: asistente.identificacion,
        actividad: evento.actividad,
        convoca: evento.convoca,
        signedAt: signedAt.toISOString(),
        evidenceHashSha256,
        otpVerificado,
      },
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({
        message: 'Este número de identificación ya se encuentra registrado en esta actividad.',
      });
    }
    console.error('Error registrando asistencia:', err);
    return res.status(500).json({ message: 'Error interno al guardar su registro de asistencia.' });
  }
});

module.exports = router;
