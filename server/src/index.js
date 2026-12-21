require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const Dependencia = require('./models/Dependencia');
const SystemSetting = require('./models/SystemSetting');
const { ROLES } = require('./config/constants');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const eventoRoutes = require('./routes/eventoRoutes');
const publicRoutes = require('./routes/publicRoutes');

const app = express();
const PORT = Number(process.env.PORT) || 4001;
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/asistencia_formats_db';

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false, // Permite incrustar el visor PDF inline en el modal/iframe de la app
  })
);
app.use(cors());
app.use(express.json({ limit: '12mb' }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'asistencia-formats-server',
    timestamp: new Date().toISOString(),
  });
});

// Rutas API
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/eventos', eventoRoutes);
app.use('/api/public', publicRoutes);

async function seedInitialData() {
  await SystemSetting.getMain();

  // Semilla de Dependencias institucionales base si la colección está vacía
  const depCount = await Dependencia.countDocuments();
  let defaultDep = null;
  if (depCount === 0) {
    const initialDeps = [
      {
        nombre: 'Departamento Administrativo de Fortalecimiento Institucional (DAFI)',
        codigo: 'DAFI',
        piso: 'Principal',
        correo: 'subdirecciondafi@armenia.gov.co',
      },
      {
        nombre: 'Subdirección de Talento Humano',
        codigo: 'PTH',
        piso: 'Principal',
        correo: 'talentohumano@armenia.gov.co',
      },
      {
        nombre: 'Departamento Administrativo de TIC (SITE)',
        codigo: 'TIC',
        piso: '3',
        correo: 'tic@armenia.gov.co',
      },
      {
        nombre: 'Oficina de Control Interno / Calidad SGI',
        codigo: 'SGI',
        piso: '4',
        correo: 'calidad@armenia.gov.co',
      },
      {
        nombre: 'Seguridad y Salud en el Trabajo (SG-SST)',
        codigo: 'SST',
        piso: 'Principal',
        correo: 'sst@armenia.gov.co',
      },
    ];
    const inserted = await Dependencia.insertMany(initialDeps);
    defaultDep = inserted[0];
    console.log('✅ Dependencias institucionales iniciales creadas.');
  } else {
    defaultDep = await Dependencia.findOne();
  }

  // Semilla de Usuario Administrador inicial si no existe ningún admin
  const adminCount = await User.countDocuments({ role: ROLES.ADMIN });
  if (adminCount === 0) {
    const initAdminUser = process.env.INIT_ADMIN_USER || 'admin';
    const initAdminPass = process.env.INIT_ADMIN_PASSWORD || 'Admin2026*';
    const passwordHash = await bcrypt.hash(initAdminPass, 10);

    await User.create({
      username: initAdminUser.toLowerCase(),
      fullName: 'Administrador General',
      email: 'admin@armenia.gov.co',
      passwordHash,
      role: ROLES.ADMIN,
      dependencia: defaultDep ? defaultDep._id : null,
      globalReader: true,
      active: true,
    });
    console.log(`✅ Usuario administrador inicial creado -> usuario: "${initAdminUser}"`);
  }
}

async function start() {
  try {
    let mongoUri = MONGODB_URI;
    if (process.env.USE_MEMORY_DB === 'true') {
      const { MongoMemoryServer } = require('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create();
      mongoUri = mongod.getUri();
      console.log('⚡ MongoDB local en memoria iniciado para vista previa rápida.');
    }
    await mongoose.connect(mongoUri);
    console.log('✅ Conectado a MongoDB correctamente.');
    await seedInitialData();

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor AsistenciaFormats escuchando en puerto ${PORT}`);
    });
  } catch (err) {
    console.error('❌ Error iniciando servidor:', err);
    process.exit(1);
  }
}

start();
