const mongoose = require('mongoose');
const { DEFAULT_CONSENT_TEXT } = require('../config/constants');

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'main',
      unique: true,
    },
    entidadNombre: {
      type: String,
      default: 'Departamento Administrativo de Fortalecimiento Institucional (DAFI) - Alcaldía de Armenia',
    },
    publicBaseUrl: {
      type: String,
      default: '', // Si está vacío, el frontend usa window.location.origin automáticamente
    },
    // Configuración de Verificación por Correo (OTP)
    requireEmailOtp: {
      type: Boolean,
      default: false, // El Admin puede activarlo en cuanto cargue credenciales SMTP
    },
    smtpHost: {
      type: String,
      default: '',
    },
    smtpPort: {
      type: Number,
      default: 587,
    },
    smtpSecure: {
      type: Boolean,
      default: false,
    },
    smtpUser: {
      type: String,
      default: '',
    },
    smtpPass: {
      type: String,
      default: '',
    },
    smtpFrom: {
      type: String,
      default: 'Notificaciones Asistencia <no-reply@armenia.gov.co>',
    },
    // Configuración Google Drive & Google Sheets (Service Account JSON)
    googleEnabled: {
      type: Boolean,
      default: false,
    },
    googleRootFolderId: {
      type: String,
      default: '',
    },
    googleServiceAccountJson: {
      type: String,
      default: '',
    },
    // Texto jurídico de consentimiento de firma electrónica + Ley 1581
    textoConsentimientoLegal: {
      type: String,
      default: DEFAULT_CONSENT_TEXT,
    },
    // =====================================================================
    // CONFIGURACIÓN DE ENVÍO AUTOMÁTICO DE CERTIFICADOS (SMTP INDEPENDIENTE + PLANTILLA DOCX)
    // =====================================================================
    certEnabled: {
      type: Boolean,
      default: false,
    },
    certSmtpHost: {
      type: String,
      default: '',
    },
    certSmtpPort: {
      type: Number,
      default: 587,
    },
    certSmtpSecure: {
      type: Boolean,
      default: false,
    },
    certSmtpUser: {
      type: String,
      default: '',
    },
    certSmtpPass: {
      type: String,
      default: '',
    },
    certSmtpFrom: {
      type: String,
      default: 'Certificados Alcaldía de Armenia <certificados@armenia.gov.co>',
    },
    certEmailSubject: {
      type: String,
      default: 'Certificado de Asistencia - {{ACTIVIDAD}}',
    },
    certEmailBody: {
      type: String,
      default:
        'Cordial saludo, {{NOMBRE}}.\n\nAdjunto encontrará su certificado oficial en formato PDF correspondiente a la actividad "{{ACTIVIDAD}}", realizada el {{FECHA}} ({{NIVEL_JERARQUICO}}).\n\nAtentamente,\nAlcaldía de Armenia - #ConMásOportunidades',
    },
    certTemplateOriginalName: {
      type: String,
      default: '',
    },
    certTemplateBase64: {
      type: String,
      default: '',
    },
    certTemplateUpdatedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

systemSettingSchema.statics.getMain = async function () {
  let doc = await this.findOne({ key: 'main' });
  if (!doc) {
    doc = await this.create({ key: 'main' });
  }
  return doc;
};

module.exports = mongoose.model('SystemSetting', systemSettingSchema);
