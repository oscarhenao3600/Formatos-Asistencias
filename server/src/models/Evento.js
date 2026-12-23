const mongoose = require('mongoose');
const { FORMAT_TYPES } = require('../config/constants');

const eventoSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    tipoFormato: {
      type: String,
      enum: [FORMAT_TYPES.CAPACITACION, FORMAT_TYPES.USO_GENERAL],
      required: true,
      default: FORMAT_TYPES.CAPACITACION,
    },
    actividad: {
      type: String,
      required: true,
      trim: true,
    },
    convoca: {
      type: String,
      required: true,
      trim: true,
    },
    dependencia: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Dependencia',
      required: true,
      index: true,
    },
    fecha: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    hora: {
      type: String, // ej. 08:30 AM
      required: true,
      trim: true,
    },
    lugar: {
      type: String,
      required: true,
      trim: true,
    },
    descripcion: {
      type: String,
      trim: true,
      default: '',
    },
    estado: {
      type: String,
      enum: ['ABIERTO', 'CERRADO'],
      default: 'ABIERTO',
      index: true,
    },
    // null = hereda configuración global Admin; true/false = fuerza OTP para este evento
    requireOtpOverride: {
      type: Boolean,
      default: null,
    },
    cupoMaximo: {
      type: Number,
      default: 0, // 0 = sin límite
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    totalAsistentes: {
      type: Number,
      default: 0,
    },
    // Rutas de documentos oficiales firmados al cerrar o regenerar
    signedPdfFilename: {
      type: String,
      default: '',
    },
    signedDocxFilename: {
      type: String,
      default: '',
    },
    pdfGeneratedAt: {
      type: Date,
      default: null,
    },
    pdfHashSha256: {
      type: String,
      default: '',
    },
    // Integración Google Drive / Sheets
    googleFolderId: {
      type: String,
      default: '',
    },
    googleSheetId: {
      type: String,
      default: '',
    },
    googleSheetUrl: {
      type: String,
      default: '',
    },
    googlePdfFileId: {
      type: String,
      default: '',
    },
    googlePdfUrl: {
      type: String,
      default: '',
    },
    googleSyncStatus: {
      type: String,
      default: 'NO_CONFIGURADO', // NO_CONFIGURADO | SINCRONIZADO | PENDIENTE | ERROR
    },
    googleLastError: {
      type: String,
      default: '',
    },
    // Estado del envío masivo de certificados al cerrar y publicar PDF firmado
    certStatus: {
      type: String,
      default: 'NO_ENVIADO', // NO_ENVIADO | ENVIANDO | COMPLETADO | PARCIAL | ERROR
    },
    certSentCount: {
      type: Number,
      default: 0,
    },
    certFailedCount: {
      type: Number,
      default: 0,
    },
    certTotalCount: {
      type: Number,
      default: 0,
    },
    certLastSentAt: {
      type: Date,
      default: null,
    },
    certLastError: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Evento', eventoSchema);
