const mongoose = require('mongoose');

const asistenteSchema = new mongoose.Schema(
  {
    evento: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Evento',
      required: true,
      index: true,
    },
    orden: {
      type: Number,
      required: true,
    },
    nombresApellidos: {
      type: String,
      required: true,
      trim: true,
    },
    identificacion: {
      type: String,
      required: true,
      trim: true,
    },
    dependenciaTexto: {
      type: String,
      required: true,
      trim: true,
    },
    poblacion: {
      type: Number, // 1..8
      required: true,
      min: 1,
      max: 8,
    },
    rangoEdad: {
      type: String, // a..f
      required: true,
      enum: ['a', 'b', 'c', 'd', 'e', 'f'],
    },
    vinculacion: {
      type: String,
      enum: ['PLANTA', 'CONTRATO', 'EXTERNO'],
      required: true,
    },
    nivelJerarquico: {
      type: String,
      enum: ['DIRECTIVO', 'PROFESIONAL', 'TECNICO', 'ASISTENCIAL', 'PONENTE', 'NO_APLICA'],
      required: true,
    },
    telefono: {
      type: String,
      required: true,
      trim: true,
    },
    correo: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    autorizoDatos: {
      type: Boolean,
      required: true,
      default: true,
    },
    consentimientoFirma: {
      type: Boolean,
      required: true,
      default: true,
    },
    textoConsentimiento: {
      type: String,
      required: true,
    },
    // Imagen PNG en DataURL o Base64 limpia + archivo en disco
    firmaDataUrl: {
      type: String,
      required: true,
    },
    firmaFilename: {
      type: String,
      default: '',
    },
    // Hash criptográfico SHA-256 del registro + trazo PNG para integridad probatoria
    evidenceHashSha256: {
      type: String,
      required: true,
    },
    otpVerificado: {
      type: Boolean,
      default: false,
    },
    audit: {
      ip: { type: String, default: '' },
      userAgent: { type: String, default: '' },
      signedAt: { type: Date, default: Date.now },
      timezone: { type: String, default: 'America/Bogota' },
    },
    googleSynced: {
      type: Boolean,
      default: false,
    },
    googleSyncError: {
      type: String,
      default: '',
    },
    // Estado de envío de certificado PDF individual al correo del participante/ponente
    certSent: {
      type: Boolean,
      default: false,
    },
    certSentAt: {
      type: Date,
      default: null,
    },
    certError: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

// Evita doble registro de la misma identificación en un mismo evento
asistenteSchema.index({ evento: 1, identificacion: 1 }, { unique: true });

module.exports = mongoose.model('Asistente', asistenteSchema);
