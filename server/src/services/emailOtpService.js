const nodemailer = require('nodemailer');
const SystemSetting = require('../models/SystemSetting');

function createTransporterFromSettings(settings) {
  if (!settings.smtpHost || !settings.smtpUser || !settings.smtpPass) {
    throw new Error('El servidor SMTP no está configurado. Contacte al administrador del sistema.');
  }

  return nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort) || 587,
    secure: Boolean(settings.smtpSecure),
    auth: {
      user: settings.smtpUser,
      pass: settings.smtpPass,
    },
  });
}

async function sendOtpEmail({ to, code, actividad, convoca }) {
  const settings = await SystemSetting.getMain();
  const transporter = createTransporterFromSettings(settings);

  const html = `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:0 auto;background:#f5f8f6;padding:24px;border-radius:16px;border:1px solid #d5e5dc;">
    <div style="background:linear-gradient(135deg,#053826,#039042,#047e73);color:#ffffff;padding:20px 24px;border-radius:12px;">
      <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;opacity:0.9;">Alcaldía de Armenia · #ConMásOportunidades</div>
      <h2 style="margin:6px 0 0;font-size:19px;font-weight:700;">Código de Confirmación de Asistencia</h2>
    </div>
    <div style="background:#ffffff;padding:24px;border-radius:12px;margin-top:16px;border:1px solid #e2e8f0;">
      <p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.5;">
        Está registrando su asistencia virtual a la actividad:
      </p>
      <div style="background:#eefbf3;border-left:4px solid #039042;padding:12px 16px;border-radius:6px;margin-bottom:18px;">
        <div style="font-weight:700;color:#0f172a;font-size:14px;">${actividad}</div>
        <div style="color:#475569;font-size:12px;margin-top:4px;">Convoca: ${convoca}</div>
      </div>
      <p style="margin:0 0 10px;color:#475569;font-size:13px;">Ingrese el siguiente código de 6 dígitos en el formulario para habilitar su firma:</p>
      <div style="text-align:center;margin:20px 0;">
        <span style="display:inline-block;background:#eefbf3;color:#047536;border:1px dashed #3cc379;font-size:30px;font-weight:800;letter-spacing:8px;padding:12px 28px;border-radius:12px;">
          ${code}
        </span>
      </div>
      <p style="margin:0;color:#64748b;font-size:12px;text-align:center;">
        Este código es válido por <strong>10 minutos</strong> y respalda la autenticidad de su firma electrónica.
      </p>
    </div>
    <p style="margin:14px 0 0;color:#64748b;font-size:11px;text-align:center;">
      ${settings.entidadNombre}
    </p>
  </div>`;

  await transporter.sendMail({
    from: settings.smtpFrom || settings.smtpUser,
    to,
    subject: `Código ${code} - Verificación de Asistencia (${actividad})`,
    html,
  });
}

async function sendTestSmtpEmail(settingsOverride, targetEmail) {
  const transporter = createTransporterFromSettings(settingsOverride);
  await transporter.verify();
  if (targetEmail) {
    await transporter.sendMail({
      from: settingsOverride.smtpFrom || settingsOverride.smtpUser,
      to: targetEmail,
      subject: 'Prueba exitosa SMTP - Sistema Control de Asistencia',
      html: `<div style="font-family:Arial,sans-serif;padding:20px;">
        <h3>Conexión SMTP verificada correctamente</h3>
        <p>El sistema de Control de Asistencia y Firma Electrónica ya puede enviar códigos OTP de verificación.</p>
      </div>`,
    });
  }
}

module.exports = {
  sendOtpEmail,
  sendTestSmtpEmail,
};
