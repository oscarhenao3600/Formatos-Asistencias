const ROLES = {
  ADMIN: 'admin',
  FUNCIONARIO: 'funcionario',
  LECTOR: 'lector',
};

const FORMAT_TYPES = {
  CAPACITACION: 'CAPACITACION',
  USO_GENERAL: 'USO_GENERAL',
};

const FORMAT_METADATA = {
  CAPACITACION: {
    codigo: 'R-DF-PTH-149',
    version: '002',
    fechaVigencia: '07/07/2026',
    titulo: 'Control de Asistencia Capacitaciones',
    proceso: 'Proceso 12. Talento Humano',
    templateFile: 'Asistencia - Capacitaciones.docx',
  },
  USO_GENERAL: {
    codigo: 'R-DF-SGI-028',
    version: '003',
    fechaVigencia: '01/06/2026',
    titulo: 'Control de Asistencia - Uso General',
    proceso: 'Sistema de Gestión Integrado',
    templateFile: 'Control de Asistencia Uso General.docx',
  },
};

const POBLACIONES = [
  { codigo: 1, label: '1. Indígenas' },
  { codigo: 2, label: '2. NARP (Negro, Afrocolombiano, Raizal y Palenquero)' },
  { codigo: 3, label: '3. Rom' },
  { codigo: 4, label: '4. Víctimas del conflicto armado' },
  { codigo: 5, label: '5. OSIGD / LGBTIQ+' },
  { codigo: 6, label: '6. Con Discapacidad' },
  { codigo: 7, label: '7. Migrante' },
  { codigo: 8, label: '8. Otros' },
];

const RANGOS_EDAD = [
  { codigo: 'a', label: 'a. 0 - 5 años' },
  { codigo: 'b', label: 'b. 6 - 12 años' },
  { codigo: 'c', label: 'c. 13 - 17 años' },
  { codigo: 'd', label: 'd. 18 - 28 años' },
  { codigo: 'e', label: 'e. 29 - 59 años' },
  { codigo: 'f', label: 'f. 60 años y más' },
];

const VINCULACIONES = [
  { codigo: 'PLANTA', label: 'Planta' },
  { codigo: 'CONTRATO', label: 'Contrato' },
  { codigo: 'EXTERNO', label: 'Externo / Ciudadanía' },
];

const NIVELES_JERARQUICOS = [
  { codigo: 'DIRECTIVO', label: 'Directivo' },
  { codigo: 'PROFESIONAL', label: 'Profesional' },
  { codigo: 'TECNICO', label: 'Técnico' },
  { codigo: 'ASISTENCIAL', label: 'Asistencial' },
  { codigo: 'NO_APLICA', label: 'No aplica' },
];

const DEFAULT_CONSENT_TEXT =
  'Declaro bajo la gravedad de juramento que asistí personalmente a la actividad indicada y acepto el uso de mi firma electrónica manuscrita capturada en este formulario con plena validez jurídica y probatoria (Ley 527 de 1999 y Decreto 2364 de 2012), así como la política institucional de tratamiento de datos personales conforme a la Ley 1581 de 2012.';

module.exports = {
  ROLES,
  FORMAT_TYPES,
  FORMAT_METADATA,
  POBLACIONES,
  RANGOS_EDAD,
  VINCULACIONES,
  NIVELES_JERARQUICOS,
  DEFAULT_CONSENT_TEXT,
};
