const mongoose = require('mongoose');

const dependenciaSchema = new mongoose.Schema(
  {
    nombre: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    codigo: {
      type: String,
      trim: true,
      default: '',
    },
    piso: {
      type: String,
      trim: true,
      default: 'Principal',
    },
    correo: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'subdirecciondafi@armenia.gov.co',
    },
    activa: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Dependencia', dependenciaSchema);
