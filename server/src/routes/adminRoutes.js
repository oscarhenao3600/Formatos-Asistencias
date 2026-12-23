const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Dependencia = require('../models/Dependencia');
const SystemSetting = require('../models/SystemSetting');
const Evento = require('../models/Evento');
const Asistente = require('../models/Asistente');
const { authenticate, authorizeRoles } = require('../middleware/auth');
const { ROLES } = require('../config/constants');
const { sendTestSmtpEmail } = require('../services/emailOtpService');
const { testGoogleDriveConnection } = require('../services/googleDriveService');
const {
  stripAccentsLower,
  buildUsersTemplateBuffer,
  parseAndNormalizeUsersExcel,
} = require('../services/userExcelService');
const {
  buildSampleCertificateDocxBuffer,
  resolveActiveCertificateTemplateBuffer,
  saveUploadedCertificateTemplate,
  inspectAndValidateCertificateDocx,
  sendTestCertificateSmtpEmail,
} = require('../services/certificateService');

const router = express.Router();

// Todas las rutas de /api/admin requieren rol ADMIN
router.use(authenticate, authorizeRoles(ROLES.ADMIN));

// =========================================================================
// USUARIOS (Admin, Funcionario, Lector)
// =========================================================================
router.get('/users', async (req, res) => {
  try {
    const users = await User.find()
      .select('-passwordHash')
      .populate('dependencia')
      .sort({ createdAt: -1 });
    return res.json({ users });
  } catch (err) {
    return res.status(500).json({ message: 'Error consultando usuarios.' });
  }
});

router.post('/users', async (req, res) => {
  try {
    const { username, fullName, email, password, role, dependenciaId, globalReader, active } =
      req.body || {};

    if (!username || !fullName || !password) {
      return res
        .status(400)
        .json({ message: 'Usuario, nombre completo y contraseña son obligatorios.' });
    }
    if (String(password).length < 6) {
      return res
        .status(400)
        .json({ message: 'La contraseña debe tener mínimo 6 caracteres.' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const exists = await User.findOne({ username: cleanUsername });
    if (exists) {
      return res.status(409).json({ message: 'Ese nombre de usuario ya existe.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      username: cleanUsername,
      fullName: String(fullName).trim(),
      email: email ? String(email).trim().toLowerCase() : '',
      passwordHash,
      role: [ROLES.ADMIN, ROLES.FUNCIONARIO, ROLES.LECTOR].includes(role)
        ? role
        : ROLES.FUNCIONARIO,
      dependencia: dependenciaId || null,
      globalReader: globalReader !== undefined ? Boolean(globalReader) : true,
      active: active !== undefined ? Boolean(active) : true,
    });

    const populated = await User.findById(user._id).select('-passwordHash').populate('dependencia');
    return res.status(201).json({ user: populated });
  } catch (err) {
    console.error('Error creando usuario:', err);
    return res.status(500).json({ message: 'Error creando usuario.' });
  }
});

router.get('/users/bulk-template', async (req, res) => {
  try {
    const dependencias = await Dependencia.find().sort({ nombre: 1 });
    const buffer = await buildUsersTemplateBuffer(dependencias);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Formato_Cargue_Masivo_Usuarios.xlsx"'
    );
    return res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('Error generando plantilla Excel de usuarios:', err);
    return res.status(500).json({ message: 'Error generando el formato Excel de usuarios.' });
  }
});

router.post('/users/bulk-excel', async (req, res) => {
  try {
    const {
      fileBase64,
      dryRun = false,
      autoCreateDependencias = true,
      updateExisting = false,
      capitalizePassword = false,
    } = req.body || {};

    if (!fileBase64 || typeof fileBase64 !== 'string') {
      return res.status(400).json({ message: 'Adjunte un archivo Excel (.xlsx) válido.' });
    }

    const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop() : fileBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (!buffer || buffer.length < 50) {
      return res.status(400).json({ message: 'El archivo Excel enviado está vacío o corrupto.' });
    }

    const [existingUsers, existingDependencias] = await Promise.all([
      User.find().select('_id username role active'),
      Dependencia.find().sort({ nombre: 1 }),
    ]);

    let parsed;
    try {
      parsed = await parseAndNormalizeUsersExcel(buffer, {
        existingUsers,
        existingDependencias,
        currentAdminId: req.user ? String(req.user._id) : '',
        autoCreateDependencias: Boolean(autoCreateDependencias),
        updateExisting: Boolean(updateExisting),
        capitalizePassword: Boolean(capitalizePassword),
      });
    } catch (parseErr) {
      console.error('Error leyendo archivo Excel de usuarios:', parseErr);
      return res.status(400).json({
        message:
          'No se pudo leer el archivo Excel. Verifique que sea un archivo .xlsx válido descargado desde el formato oficial.',
      });
    }

    if (!parsed.rows || parsed.rows.length === 0) {
      return res.status(400).json({
        message:
          'El archivo Excel no contiene filas con usuarios diligenciados. Ingrese los datos a partir de la fila 5.',
      });
    }

    const sanitizeRow = ({ password, ...rest }) => ({
      ...rest,
      passwordMask: password ? '•'.repeat(Math.min(password.length, 10)) : '',
    });

    if (dryRun) {
      return res.json({
        dryRun: true,
        summary: parsed.summary,
        rows: parsed.rows.map(sanitizeRow),
      });
    }

    const validRows = parsed.rows.filter((r) => r.valid);
    if (validRows.length === 0) {
      return res.status(400).json({
        message: 'Ninguna fila cumple las validaciones para importarse. Revise las observaciones.',
        summary: parsed.summary,
        rows: parsed.rows.map(sanitizeRow),
      });
    }

    // Si hay dependencias nuevas en filas válidas y autoCreateDependencias=true, crearlas primero
    const depMapByNorm = new Map();
    existingDependencias.forEach((d) => {
      depMapByNorm.set(stripAccentsLower(d.nombre), d._id);
    });

    let createdDependenciasCount = 0;
    if (autoCreateDependencias) {
      for (const row of validRows) {
        if (row.isNewDependencia && row.dependenciaNombre) {
          const normKey = stripAccentsLower(row.dependenciaNombre);
          if (!depMapByNorm.has(normKey)) {
            const newDep = await Dependencia.create({
              nombre: row.dependenciaNombre,
              codigo: '',
              piso: 'Principal',
              correo: 'subdirecciondafi@armenia.gov.co',
              activa: true,
            });
            depMapByNorm.set(normKey, newDep._id);
            createdDependenciasCount += 1;
          }
        }
      }
    }

    let createdCount = 0;
    let updatedCount = 0;
    const executionErrors = new Map();

    for (const row of validRows) {
      try {
        const resolvedDepId =
          row.dependenciaId ||
          (row.isNewDependencia
            ? depMapByNorm.get(stripAccentsLower(row.dependenciaNombre)) || null
            : null);

        if (row.action === 'create') {
          const passwordHash = await bcrypt.hash(String(row.password), 10);
          await User.create({
            username: row.username,
            fullName: row.fullName,
            email: row.email,
            passwordHash,
            role: row.role,
            dependencia: resolvedDepId,
            globalReader: row.globalReader,
            active: row.active,
          });
          createdCount += 1;
        } else if (row.action === 'update' && row.existingUserId) {
          const updateFields = {
            fullName: row.fullName,
            email: row.email,
            role: row.role,
            dependencia: resolvedDepId,
            globalReader: row.globalReader,
            active: row.active,
          };
          if (row.password) {
            updateFields.passwordHash = await bcrypt.hash(String(row.password), 10);
          }
          await User.findByIdAndUpdate(row.existingUserId, { $set: updateFields });
          updatedCount += 1;
        }
      } catch (rowErr) {
        executionErrors.set(
          row.rowNumber,
          rowErr.code === 11000
            ? `El usuario @${row.username} ya existe.`
            : 'Error guardando fila en base de datos.'
        );
      }
    }

    const finalRows = parsed.rows.map((r) => {
      const clean = sanitizeRow(r);
      if (executionErrors.has(r.rowNumber)) {
        return {
          ...clean,
          valid: false,
          errors: [...clean.errors, executionErrors.get(r.rowNumber)],
        };
      }
      return clean;
    });

    const skippedCount = parsed.rows.length - (createdCount + updatedCount);

    const parts = [];
    if (createdCount > 0) parts.push(`${createdCount} usuario(s) creado(s)`);
    if (updatedCount > 0) parts.push(`${updatedCount} actualizado(s)`);
    if (createdDependenciasCount > 0) {
      parts.push(`${createdDependenciasCount} dependencia(s) nueva(s) creada(s)`);
    }
    if (skippedCount > 0) parts.push(`${skippedCount} fila(s) omitida(s) con errores`);

    return res.status(201).json({
      dryRun: false,
      createdCount,
      updatedCount,
      skippedCount,
      createdDependenciasCount,
      summary: parsed.summary,
      rows: finalRows,
      message: parts.length
        ? `Cargue masivo finalizado: ${parts.join(', ')}.`
        : 'Cargue masivo procesado.',
    });
  } catch (err) {
    console.error('Error en cargue masivo Excel de usuarios:', err);
    return res.status(500).json({ message: 'Error interno procesando el cargue masivo.' });
  }
});

router.put('/users/:id', async (req, res) => {
  try {
    const { fullName, email, password, role, dependenciaId, globalReader, active } = req.body || {};
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Usuario no encontrado.' });
    }

    // Evitar que el admin actual se desactive o quite rol admin a sí mismo por error
    if (user._id.toString() === req.user._id.toString()) {
      if (active === false || (role && role !== ROLES.ADMIN)) {
        return res.status(400).json({
          message: 'No puede desactivar ni quitar privilegios de Administrador a su propia cuenta.',
        });
      }
    }

    if (fullName) user.fullName = String(fullName).trim();
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (role && [ROLES.ADMIN, ROLES.FUNCIONARIO, ROLES.LECTOR].includes(role)) {
      user.role = role;
    }
    if (dependenciaId !== undefined) {
      user.dependencia = dependenciaId || null;
    }
    if (globalReader !== undefined) {
      user.globalReader = Boolean(globalReader);
    }
    if (active !== undefined) {
      user.active = Boolean(active);
    }
    if (password && String(password).trim().length > 0) {
      if (String(password).length < 6) {
        return res
          .status(400)
          .json({ message: 'La nueva contraseña debe tener mínimo 6 caracteres.' });
      }
      user.passwordHash = await bcrypt.hash(String(password), 10);
    }

    await user.save();
    const populated = await User.findById(user._id).select('-passwordHash').populate('dependencia');
    return res.json({ user: populated });
  } catch (err) {
    return res.status(500).json({ message: 'Error actualizando usuario.' });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Usuario no encontrado.' });
    }

    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({
        message: 'No puede eliminar su propia cuenta de administrador con la que tiene sesión activa.',
      });
    }

    // Si el usuario tenía capacitaciones creadas, se reasignan al administrador que lo elimina para no dejar registros huérfanos
    await Evento.updateMany({ createdBy: user._id }, { $set: { createdBy: req.user._id } });
    await Evento.updateMany({ closedBy: user._id }, { $set: { closedBy: req.user._id } });

    await User.findByIdAndDelete(user._id);
    return res.json({ message: `Usuario @${user.username} eliminado correctamente.` });
  } catch (err) {
    console.error('Error eliminando usuario:', err);
    return res.status(500).json({ message: 'Error eliminando usuario.' });
  }
});

// =========================================================================
// DEPENDENCIAS
// =========================================================================
router.get('/dependencias', async (req, res) => {
  try {
    const dependencias = await Dependencia.find().sort({ nombre: 1 });
    return res.json({ dependencias });
  } catch (err) {
    return res.status(500).json({ message: 'Error listando dependencias.' });
  }
});

router.post('/dependencias', async (req, res) => {
  try {
    const { nombre, codigo, piso, correo, activa } = req.body || {};
    if (!nombre || !String(nombre).trim()) {
      return res.status(400).json({ message: 'El nombre de la dependencia es obligatorio.' });
    }
    const exists = await Dependencia.findOne({
      nombre: { $regex: `^${String(nombre).trim()}$`, $options: 'i' },
    });
    if (exists) {
      return res.status(409).json({ message: 'Ya existe una dependencia con ese nombre.' });
    }

    const dep = await Dependencia.create({
      nombre: String(nombre).trim(),
      codigo: codigo ? String(codigo).trim() : '',
      piso: piso ? String(piso).trim() : 'Principal',
      correo: correo ? String(correo).trim().toLowerCase() : 'subdirecciondafi@armenia.gov.co',
      activa: activa !== undefined ? Boolean(activa) : true,
    });
    return res.status(201).json({ dependencia: dep });
  } catch (err) {
    return res.status(500).json({ message: 'Error creando dependencia.' });
  }
});

router.put('/dependencias/:id', async (req, res) => {
  try {
    const { nombre, codigo, piso, correo, activa } = req.body || {};
    const dep = await Dependencia.findById(req.params.id);
    if (!dep) {
      return res.status(404).json({ message: 'Dependencia no encontrada.' });
    }
    if (nombre) dep.nombre = String(nombre).trim();
    if (codigo !== undefined) dep.codigo = String(codigo).trim();
    if (piso !== undefined) dep.piso = String(piso).trim();
    if (correo !== undefined) dep.correo = String(correo).trim().toLowerCase();
    if (activa !== undefined) dep.activa = Boolean(activa);
    await dep.save();
    return res.json({ dependencia: dep });
  } catch (err) {
    return res.status(500).json({ message: 'Error actualizando dependencia.' });
  }
});

router.delete('/dependencias/:id', async (req, res) => {
  try {
    const dep = await Dependencia.findById(req.params.id);
    if (!dep) {
      return res.status(404).json({ message: 'Dependencia no encontrada.' });
    }

    const eventosAsociados = await Evento.countDocuments({ dependencia: dep._id });
    if (eventosAsociados > 0) {
      return res.status(400).json({
        message: `Esta dependencia tiene ${eventosAsociados} capacitación(es) o listado(s) asociado(s). Elimine o reasigne primero esas actividades, o desmarque "Dependencia activa" para ocultarla.`,
      });
    }

    await User.updateMany({ dependencia: dep._id }, { $set: { dependencia: null } });
    await Dependencia.findByIdAndDelete(dep._id);

    return res.json({ message: `Dependencia "${dep.nombre}" eliminada correctamente.` });
  } catch (err) {
    console.error('Error eliminando dependencia:', err);
    return res.status(500).json({ message: 'Error eliminando dependencia.' });
  }
});

// =========================================================================
// CONFIGURACIÓN DEL SISTEMA (SMTP / OTP / GOOGLE DRIVE / CONSENTIMIENTO)
// =========================================================================
router.get('/settings', async (req, res) => {
  try {
    const settings = await SystemSetting.getMain();
    let serviceAccountEmail = '';
    if (settings.googleServiceAccountJson) {
      try {
        serviceAccountEmail = JSON.parse(settings.googleServiceAccountJson).client_email || '';
      } catch (_) {}
    }

    let certTemplatePlaceholders = [];
    if (settings.certTemplateBase64) {
      try {
        const info = inspectAndValidateCertificateDocx(
          Buffer.from(settings.certTemplateBase64, 'base64')
        );
        certTemplatePlaceholders = info.placeholders || [];
      } catch (_) {}
    }

    return res.json({
      settings: {
        entidadNombre: settings.entidadNombre,
        publicBaseUrl: settings.publicBaseUrl,
        requireEmailOtp: settings.requireEmailOtp,
        smtpHost: settings.smtpHost,
        smtpPort: settings.smtpPort,
        smtpSecure: settings.smtpSecure,
        smtpUser: settings.smtpUser,
        hasSmtpPass: Boolean(settings.smtpPass),
        smtpFrom: settings.smtpFrom,
        googleEnabled: settings.googleEnabled,
        googleRootFolderId: settings.googleRootFolderId,
        hasGoogleCredentials: Boolean(settings.googleServiceAccountJson),
        serviceAccountEmail,
        textoConsentimientoLegal: settings.textoConsentimientoLegal,
        // Configuración exclusiva de Certificados
        certEnabled: Boolean(settings.certEnabled),
        certSmtpHost: settings.certSmtpHost || '',
        certSmtpPort: settings.certSmtpPort || 587,
        certSmtpSecure: Boolean(settings.certSmtpSecure),
        certSmtpUser: settings.certSmtpUser || '',
        hasCertSmtpPass: Boolean(settings.certSmtpPass),
        certSmtpFrom:
          settings.certSmtpFrom ||
          'Certificados Alcaldía de Armenia <certificados@armenia.gov.co>',
        certEmailSubject:
          settings.certEmailSubject || 'Certificado de Asistencia - {{ACTIVIDAD}}',
        certEmailBody: settings.certEmailBody || '',
        hasCertTemplate: Boolean(settings.certTemplateBase64),
        certTemplateOriginalName: settings.certTemplateOriginalName || '',
        certTemplateUpdatedAt: settings.certTemplateUpdatedAt || null,
        certTemplatePlaceholders,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: 'Error cargando configuración.' });
  }
});

router.put('/settings', async (req, res) => {
  try {
    const settings = await SystemSetting.getMain();
    const {
      entidadNombre,
      publicBaseUrl,
      requireEmailOtp,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      smtpPass,
      smtpFrom,
      googleEnabled,
      googleRootFolderId,
      googleServiceAccountJson,
      textoConsentimientoLegal,
      certEnabled,
      certSmtpHost,
      certSmtpPort,
      certSmtpSecure,
      certSmtpUser,
      certSmtpPass,
      certSmtpFrom,
      certEmailSubject,
      certEmailBody,
    } = req.body || {};

    if (entidadNombre !== undefined) settings.entidadNombre = String(entidadNombre).trim();
    if (publicBaseUrl !== undefined) {
      settings.publicBaseUrl = String(publicBaseUrl).trim().replace(/\/+$/, '');
    }
    if (requireEmailOtp !== undefined) settings.requireEmailOtp = Boolean(requireEmailOtp);
    if (smtpHost !== undefined) settings.smtpHost = String(smtpHost).trim();
    if (smtpPort !== undefined) settings.smtpPort = Number(smtpPort) || 587;
    if (smtpSecure !== undefined) settings.smtpSecure = Boolean(smtpSecure);
    if (smtpUser !== undefined) settings.smtpUser = String(smtpUser).trim();
    if (smtpPass !== undefined && String(smtpPass).trim() !== '') {
      settings.smtpPass = String(smtpPass);
    }
    if (smtpFrom !== undefined) settings.smtpFrom = String(smtpFrom).trim();

    if (googleEnabled !== undefined) settings.googleEnabled = Boolean(googleEnabled);
    if (googleRootFolderId !== undefined) {
      settings.googleRootFolderId = String(googleRootFolderId).trim();
    }
    if (
      googleServiceAccountJson !== undefined &&
      String(googleServiceAccountJson).trim() !== ''
    ) {
      // Validar que sea JSON válido con client_email y private_key
      let parsed;
      try {
        parsed = JSON.parse(googleServiceAccountJson);
      } catch (e) {
        return res
          .status(400)
          .json({ message: 'El contenido de Google Service Account no es un JSON válido.' });
      }
      if (!parsed.client_email || !parsed.private_key) {
        return res.status(400).json({
          message: 'El JSON de Service Account debe incluir client_email y private_key.',
        });
      }
      settings.googleServiceAccountJson = String(googleServiceAccountJson).trim();
    }

    if (textoConsentimientoLegal && String(textoConsentimientoLegal).trim()) {
      settings.textoConsentimientoLegal = String(textoConsentimientoLegal).trim();
    }

    // Guardar configuración exclusiva de Certificados
    if (certEnabled !== undefined) settings.certEnabled = Boolean(certEnabled);
    if (certSmtpHost !== undefined) settings.certSmtpHost = String(certSmtpHost).trim();
    if (certSmtpPort !== undefined) settings.certSmtpPort = Number(certSmtpPort) || 587;
    if (certSmtpSecure !== undefined) settings.certSmtpSecure = Boolean(certSmtpSecure);
    if (certSmtpUser !== undefined) settings.certSmtpUser = String(certSmtpUser).trim();
    if (certSmtpPass !== undefined && String(certSmtpPass).trim() !== '') {
      settings.certSmtpPass = String(certSmtpPass);
    }
    if (certSmtpFrom !== undefined) settings.certSmtpFrom = String(certSmtpFrom).trim();
    if (certEmailSubject !== undefined) settings.certEmailSubject = String(certEmailSubject).trim();
    if (certEmailBody !== undefined) settings.certEmailBody = String(certEmailBody);

    await settings.save();
    return res.json({ message: 'Configuración guardada correctamente.' });
  } catch (err) {
    return res.status(500).json({ message: 'Error guardando configuración.' });
  }
});

router.post('/settings/test-smtp', async (req, res) => {
  try {
    const saved = await SystemSetting.getMain();
    const {
      smtpHost = saved.smtpHost,
      smtpPort = saved.smtpPort,
      smtpSecure = saved.smtpSecure,
      smtpUser = saved.smtpUser,
      smtpPass,
      smtpFrom = saved.smtpFrom,
      targetEmail,
    } = req.body || {};

    await sendTestSmtpEmail(
      {
        smtpHost,
        smtpPort,
        smtpSecure,
        smtpUser,
        smtpPass: smtpPass && String(smtpPass).trim() ? smtpPass : saved.smtpPass,
        smtpFrom,
      },
      targetEmail
    );

    return res.json({
      message: targetEmail
        ? `Correo de prueba enviado con éxito a ${targetEmail}`
        : 'Conexión SMTP verificada con éxito.',
    });
  } catch (err) {
    return res.status(400).json({
      message: `Fallo en conexión SMTP: ${err.message}`,
    });
  }
});

router.post('/settings/test-cert-smtp', async (req, res) => {
  try {
    const saved = await SystemSetting.getMain();
    const {
      certSmtpHost = saved.certSmtpHost,
      certSmtpPort = saved.certSmtpPort,
      certSmtpSecure = saved.certSmtpSecure,
      certSmtpUser = saved.certSmtpUser,
      certSmtpPass,
      certSmtpFrom = saved.certSmtpFrom,
      certEmailSubject = saved.certEmailSubject,
      certEmailBody = saved.certEmailBody,
      targetEmail,
    } = req.body || {};

    await sendTestCertificateSmtpEmail(
      {
        certSmtpHost,
        certSmtpPort,
        certSmtpSecure,
        certSmtpUser,
        certSmtpPass: certSmtpPass && String(certSmtpPass).trim() ? certSmtpPass : saved.certSmtpPass,
        certSmtpFrom,
        certEmailSubject,
        certEmailBody,
      },
      targetEmail,
      saved
    );

    return res.json({
      message: targetEmail
        ? `Certificado PDF de prueba generado y enviado con éxito a ${targetEmail}`
        : 'Conexión SMTP de Certificados verificada con éxito.',
    });
  } catch (err) {
    return res.status(400).json({
      message: `Fallo en correo SMTP de Certificados: ${err.message}`,
    });
  }
});

router.get('/certificates/sample-template', async (req, res) => {
  try {
    const buffer = buildSampleCertificateDocxBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Plantilla_Base_Certificado_Alcaldia_Armenia.docx"'
    );
    return res.send(buffer);
  } catch (err) {
    console.error('Error generando plantilla base de certificado:', err);
    return res.status(500).json({ message: 'Error generando plantilla Word de certificado.' });
  }
});

router.get('/certificates/current-template', async (req, res) => {
  try {
    const settings = await SystemSetting.getMain();
    const buffer = resolveActiveCertificateTemplateBuffer(settings);
    const filename =
      settings.certTemplateOriginalName || 'Plantilla_Certificado_Activa_Alcaldia_Armenia.docx';
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
  } catch (err) {
    return res.status(500).json({ message: 'Error descargando plantilla actual de certificado.' });
  }
});

router.post('/certificates/template', async (req, res) => {
  try {
    const { fileName, fileBase64 } = req.body || {};
    if (!fileBase64 || typeof fileBase64 !== 'string') {
      return res.status(400).json({ message: 'Seleccione un archivo Word (.docx) válido.' });
    }

    const { cleanBase64, placeholders } = saveUploadedCertificateTemplate(fileBase64);
    const settings = await SystemSetting.getMain();
    settings.certTemplateOriginalName = fileName ? String(fileName).trim() : 'Certificado.docx';
    settings.certTemplateBase64 = cleanBase64;
    settings.certTemplateUpdatedAt = new Date();
    await settings.save();

    return res.json({
      message: `Plantilla "${settings.certTemplateOriginalName}" guardada y validada correctamente.`,
      certTemplateOriginalName: settings.certTemplateOriginalName,
      certTemplateUpdatedAt: settings.certTemplateUpdatedAt,
      certTemplatePlaceholders: placeholders,
    });
  } catch (err) {
    return res.status(400).json({
      message: err.message || 'No se pudo procesar la plantilla Word (.docx) subida.',
    });
  }
});

router.post('/settings/test-google', async (req, res) => {
  try {
    const saved = await SystemSetting.getMain();
    const jsonToUse =
      req.body && req.body.googleServiceAccountJson && req.body.googleServiceAccountJson.trim()
        ? req.body.googleServiceAccountJson.trim()
        : saved.googleServiceAccountJson;
    const folderIdToUse =
      req.body && req.body.googleRootFolderId && req.body.googleRootFolderId.trim()
        ? req.body.googleRootFolderId.trim()
        : saved.googleRootFolderId;

    const info = await testGoogleDriveConnection(jsonToUse, folderIdToUse);
    return res.json({
      message: `Conectado exitosamente a la carpeta "${info.folderName}" con ${info.clientEmail}`,
      info,
    });
  } catch (err) {
    return res.status(400).json({
      message: `No se pudo conectar a Google Drive: ${err.message}`,
    });
  }
});

router.get('/metrics', async (req, res) => {
  try {
    const [totalUsers, totalDependencias, totalEventos, totalAbiertos, totalCerrados, totalFirmas] =
      await Promise.all([
        User.countDocuments(),
        Dependencia.countDocuments({ activa: true }),
        Evento.countDocuments(),
        Evento.countDocuments({ estado: 'ABIERTO' }),
        Evento.countDocuments({ estado: 'CERRADO' }),
        Asistente.countDocuments(),
      ]);

    return res.json({
      totalUsers,
      totalDependencias,
      totalEventos,
      totalAbiertos,
      totalCerrados,
      totalFirmas,
    });
  } catch (err) {
    return res.status(500).json({ message: 'Error obteniendo métricas globales.' });
  }
});

module.exports = router;
