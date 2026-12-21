const mongoose = require('mongoose');
const { ROLES } = require('../config/constants');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: [ROLES.ADMIN, ROLES.FUNCIONARIO, ROLES.LECTOR],
      required: true,
      default: ROLES.FUNCIONARIO,
    },
    dependencia: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Dependencia',
      default: null,
    },
    // Para rol LECTOR: si globalReader=true puede consultar PDFs firmados de todas las dependencias clasificadas;
    // si globalReader=false solo ve los PDFs firmados de su dependencia asignada.
    globalReader: {
      type: Boolean,
      default: true,
    },
    active: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
