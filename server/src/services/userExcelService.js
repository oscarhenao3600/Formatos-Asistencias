const ExcelJS = require('exceljs');
const { ROLES } = require('../config/constants');

/**
 * Extrae texto plano limpio desde cualquier tipo de valor de celda de ExcelJS
 * (strings, números, hipervínculos mailto:, richText, fórmulas).
 */
function extractCellText(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).trim();
  if (val instanceof Date) return val.toISOString();

  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText
        .map((part) => (part && part.text ? String(part.text) : ''))
        .join('')
        .trim();
    }
    if (val.text !== undefined) {
      return extractCellText(val.text);
    }
    if (val.result !== undefined) {
      return extractCellText(val.result);
    }
  }

  return '';
}

/**
 * Elimina tildes/diacríticos y pasa a minúsculas para comparaciones tolerantes.
 */
function stripAccentsLower(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Convierte cualquier texto a formato "Primera Letra En Mayúscula" (Title Case en español).
 * Ej: "juan carlos pérez gómez" -> "Juan Carlos Pérez Gómez"
 *     "MARÍA-JOSÉ LÓPEZ" -> "María-José López"
 */
function toTitleCaseWords(value, { preserveUpperAcronyms = false } = {}) {
  const clean = String(value || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!clean) return '';

  return clean
    .split(' ')
    .map((token) => {
      if (preserveUpperAcronyms && /^\(?[A-Z0-9-]{2,10}\)?$/.test(token) && /[A-Z]{2,}/.test(token)) {
        return token;
      }
      const lower = token.toLocaleLowerCase('es-CO');
      return lower.replace(/^[a-záéíóúüñ]|([-(/])[a-záéíóúüñ]/gi, (match) =>
        match.toLocaleUpperCase('es-CO')
      );
    })
    .join(' ');
}

function capitalizeFirstChar(value) {
  const str = String(value || '');
  if (!str) return '';
  return str.charAt(0).toLocaleUpperCase('es-CO') + str.slice(1);
}

function formatRoleLabel(role) {
  if (role === ROLES.ADMIN) return 'Admin';
  if (role === ROLES.LECTOR) return 'Lector';
  return 'Funcionario';
}

function parseRoleValue(raw) {
  const norm = stripAccentsLower(raw);
  if (!norm) return { role: ROLES.FUNCIONARIO, valid: true };
  if (['admin', 'administrador', 'administradora'].includes(norm)) {
    return { role: ROLES.ADMIN, valid: true };
  }
  if (['funcionario', 'funcionaria', 'operador', 'creador'].includes(norm)) {
    return { role: ROLES.FUNCIONARIO, valid: true };
  }
  if (['lector', 'lectora', 'consulta', 'auditor'].includes(norm)) {
    return { role: ROLES.LECTOR, valid: true };
  }
  return { role: null, valid: false };
}

function parseBooleanSiNo(raw, defaultValue = true) {
  const norm = stripAccentsLower(raw);
  if (!norm) return { value: defaultValue, valid: true };
  if (['si', 's', 'yes', 'y', 'true', '1', 'activo', 'activa'].includes(norm)) {
    return { value: true, valid: true };
  }
  if (['no', 'n', 'false', '0', 'inactivo', 'inactiva'].includes(norm)) {
    return { value: false, valid: true };
  }
  return { value: defaultValue, valid: false };
}

/**
 * Construye el archivo Excel (.xlsx) oficial de plantilla para cargue masivo de usuarios,
 * incluyendo listas desplegables alimentadas con las dependencias actuales del sistema.
 */
async function buildUsersTemplateBuffer(dependencias = []) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistema Control de Asistencia';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Usuarios', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  const catalogSheet = workbook.addWorksheet('Catalogos');

  // =========================================================================
  // HOJA 2: CATÁLOGOS Y GUÍA RÁPIDA (Todas las opciones con Primera Letra Mayúscula)
  // =========================================================================
  const activeDeps = dependencias.filter((d) => d.activa !== false);
  const depOptions = [
    'Sin Dependencia',
    ...activeDeps.map((d) => toTitleCaseWords(d.nombre, { preserveUpperAcronyms: true })),
  ];

  catalogSheet.columns = [
    { header: 'Dependencias Disponibles', key: 'dep', width: 54 },
    { header: 'Sigla / Código', key: 'cod', width: 16 },
    { header: 'Roles Permitidos', key: 'rol', width: 20 },
    { header: 'Opciones Sí / No', key: 'sino', width: 18 },
  ];

  const catHeader = catalogSheet.getRow(1);
  catHeader.height = 24;
  catHeader.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF053826' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  const rolesList = ['Funcionario', 'Lector', 'Admin'];
  const siNoList = ['Sí', 'No'];
  const maxCatRows = Math.max(depOptions.length, rolesList.length, siNoList.length);

  for (let i = 0; i < maxCatRows; i += 1) {
    const depObj = i > 0 ? activeDeps[i - 1] : null;
    catalogSheet.addRow({
      dep: depOptions[i] || '',
      cod: i === 0 ? '—' : (depObj && depObj.codigo) || '',
      rol: rolesList[i] || '',
      sino: siNoList[i] || '',
    });
  }

  // Bloque de ejemplos de referencia en Hoja 2 (para no ensuciar las filas de cargue de Hoja 1)
  const guideStartRow = maxCatRows + 4;
  catalogSheet.mergeCells(guideStartRow, 1, guideStartRow, 4);
  const guideTitle = catalogSheet.getCell(guideStartRow, 1);
  guideTitle.value = 'Ejemplos De Diligenciamiento (Todo Con Primera Letra En Mayúscula)';
  guideTitle.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  guideTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047E73' } };
  guideTitle.alignment = { vertical: 'middle', horizontal: 'left' };
  catalogSheet.getRow(guideStartRow).height = 24;

  const notes = [
    '1. Usuario (Login) *: Identificador único sin espacios (Ej: Carlos.Gomez o Jperez). Al iniciar sesión no distingue mayúsculas/minúsculas.',
    '2. Contraseña *: Mínimo 6 caracteres (Ej: Armenia2026*).',
    '3. Nombre Completo *: Se guarda automáticamente con Primera Letra En Mayúscula en cada palabra (Ej: Carlos Andrés Gómez Pérez).',
    '4. Correo Institucional: Opcional (Ej: Carlos.Gomez@armenia.gov.co).',
    '5. Rol *: Seleccione de la lista desplegable: Funcionario, Lector o Admin.',
    '6. Dependencia: Seleccione de la lista desplegable o escriba una nueva (se formateará con Primera Letra En Mayúscula).',
    '7. Lector Global: Solo aplica para Rol Lector ("Sí" ve PDFs de todas las dependencias; "No" solo ve su dependencia).',
    '8. Activo: "Sí" permite iniciar sesión inmediatamente; "No" crea la cuenta desactivada.',
  ];

  notes.forEach((line, idx) => {
    const rIdx = guideStartRow + 1 + idx;
    catalogSheet.mergeCells(rIdx, 1, rIdx, 4);
    const cell = catalogSheet.getCell(rIdx, 1);
    cell.value = line;
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
  });

  // =========================================================================
  // HOJA 1: PLANTILLA PRINCIPAL DE CARGUE MASIVO
  // =========================================================================
  const columns = [
    { header: 'Usuario (Login) *', width: 22 },
    { header: 'Contraseña *', width: 20 },
    { header: 'Nombre Completo *', width: 34 },
    { header: 'Correo Institucional', width: 32 },
    { header: 'Rol *', width: 18 },
    { header: 'Dependencia', width: 48 },
    { header: 'Lector Global', width: 16 },
    { header: 'Activo', width: 14 },
  ];

  columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = col.width;
    sheet.getColumn(idx + 1).numFmt = '@';
  });

  // Fila 1: Título institucional
  sheet.mergeCells(1, 1, 1, 8);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = 'Alcaldía De Armenia · Formato Oficial Para Cargue Masivo De Usuarios';
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF053826' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 28;

  // Fila 2: Instrucciones clave
  sheet.mergeCells(2, 1, 2, 8);
  const infoCell = sheet.getCell(2, 1);
  infoCell.value =
    'Instrucciones: Diligencie un usuario por fila desde la fila 5. Use las listas desplegables para evitar errores de digitación. Todo texto escrito se normalizará con Primera Letra En Mayúscula.';
  infoCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF064C26' } };
  infoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEFBF3' } };
  infoCell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  sheet.getRow(2).height = 26;

  // Fila 3: Guía de ejemplos por columna
  const hints = [
    'Ej: Carlos.Gomez',
    'Mín. 6 caracteres',
    'Ej: Carlos Andrés Gómez',
    'Ej: Correo@armenia.gov.co',
    'Funcionario / Lector / Admin',
    'Seleccione De La Lista',
    'Sí / No (Rol Lector)',
    'Sí / No',
  ];
  const hintRow = sheet.getRow(3);
  hintRow.values = hints;
  hintRow.height = 19;
  hintRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    };
  });

  // Fila 4: Encabezados oficiales
  const headerRow = sheet.getRow(4);
  headerRow.values = columns.map((c) => c.header);
  headerRow.height = 26;
  headerRow.eachCell((cell, colNumber) => {
    const isRequired = [1, 2, 3, 5].includes(colNumber);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isRequired ? 'FF039042' : 'FF047E73' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E293B' } },
      bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
      left: { style: 'thin', color: { argb: 'FF475569' } },
      right: { style: 'thin', color: { argb: 'FF475569' } },
    };
  });

  // Preparar filas 5 a 304 con formato Texto y listas desplegables (Data Validation)
  const depEndRow = Math.max(2, depOptions.length + 1);
  const templateDataRows = 300;

  for (let r = 5; r < 5 + templateDataRows; r += 1) {
    const row = sheet.getRow(r);
    row.height = 21;

    for (let c = 1; c <= 8; c += 1) {
      const cell = row.getCell(c);
      cell.numFmt = '@';
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: [5, 7, 8].includes(c) ? 'center' : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }

    // Columna 5: Rol
    row.getCell(5).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Funcionario,Lector,Admin"'],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'Rol Inválido',
      error: 'Seleccione un rol válido de la lista: Funcionario, Lector o Admin.',
    };

    // Columna 6: Dependencia (permite seleccionar del catálogo o escribir una nueva con aviso suave)
    row.getCell(6).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`=Catalogos!$A$2:$A$${depEndRow}`],
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'Dependencia Nueva',
      error:
        'Esta dependencia no está aún en el catálogo actual. Si continúa, podrá crearse automáticamente con Primera Letra En Mayúscula.',
    };

    // Columna 7: Lector Global
    row.getCell(7).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Sí,No"'],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'Valor Inválido',
      error: 'Seleccione Sí o No.',
    };

    // Columna 8: Activo
    row.getCell(8).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Sí,No"'],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'Valor Inválido',
      error: 'Seleccione Sí o No.',
    };
  }

  return workbook.xlsx.writeBuffer();
}

/**
 * Detecta el mapeo de columnas desde la fila de encabezados o usa el orden oficial por defecto.
 */
function detectHeaderMapping(worksheet) {
  const defaultMap = {
    headerRowNumber: 4,
    cols: {
      username: 1,
      password: 2,
      fullName: 3,
      email: 4,
      role: 5,
      dependencia: 6,
      globalReader: 7,
      active: 8,
    },
  };

  for (let r = 1; r <= Math.min(10, worksheet.rowCount); r += 1) {
    const row = worksheet.getRow(r);
    const detected = {};

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const h = stripAccentsLower(extractCellText(cell.value)).replace(/\*/g, '').trim();
      if (!h) return;

      if (h.includes('usuario') || h === 'login' || h === 'username') {
        detected.username = colNumber;
      } else if (h.includes('contrasena') || h.includes('clave') || h.includes('password')) {
        detected.password = colNumber;
      } else if (h.includes('nombre') || h === 'fullname') {
        detected.fullName = colNumber;
      } else if (h.includes('correo') || h.includes('email') || h.includes('mail')) {
        detected.email = colNumber;
      } else if (h === 'rol' || h.startsWith('rol ') || h === 'role' || h === 'perfil') {
        detected.role = colNumber;
      } else if (h.includes('dependencia') || h === 'area' || h === 'oficina') {
        detected.dependencia = colNumber;
      } else if (h.includes('lector global') || h.includes('alcance') || h === 'globalreader') {
        detected.globalReader = colNumber;
      } else if (h.includes('activo') || h === 'estado' || h === 'active') {
        detected.active = colNumber;
      }
    });

    if (detected.username && detected.fullName) {
      return {
        headerRowNumber: r,
        cols: {
          ...defaultMap.cols,
          ...detected,
        },
      };
    }
  }

  return defaultMap;
}

/**
 * Busca una dependencia existente por nombre o por sigla/código (ignorando mayúsculas y tildes).
 */
function findMatchingDependencia(rawDep, existingDependencias = []) {
  const norm = stripAccentsLower(rawDep);
  if (!norm || ['sin dependencia', 'sin dependencia especifica', 'ninguna', '-', '—', 'n/a'].includes(norm)) {
    return { matched: null, isBlank: true };
  }

  const byExactNameOrCode = existingDependencias.find((d) => {
    const dName = stripAccentsLower(d.nombre);
    const dCode = stripAccentsLower(d.codigo);
    return dName === norm || (dCode && dCode === norm);
  });

  if (byExactNameOrCode) {
    return { matched: byExactNameOrCode, isBlank: false };
  }

  return { matched: null, isBlank: false };
}

/**
 * Lee y valida un archivo Excel (.xlsx) de usuarios aplicando normalización
 * con Primera Letra En Mayúscula.
 */
async function parseAndNormalizeUsersExcel(
  buffer,
  {
    existingUsers = [],
    existingDependencias = [],
    currentAdminId = '',
    autoCreateDependencias = true,
    updateExisting = false,
    capitalizePassword = false,
  } = {}
) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet =
    workbook.getWorksheet('Usuarios') ||
    workbook.worksheets.find((ws) => stripAccentsLower(ws.name) !== 'catalogos') ||
    workbook.worksheets[0];

  if (!worksheet) {
    throw new Error('El archivo Excel no contiene hojas válidas para procesar.');
  }

  const { headerRowNumber, cols } = detectHeaderMapping(worksheet);

  const existingByUsername = new Map();
  existingUsers.forEach((u) => {
    existingByUsername.set(String(u.username).toLowerCase(), u);
  });

  const seenUsernamesInFile = new Map();
  const pendingNewDependencias = new Map(); // normKey -> formattedName
  const rows = [];

  for (let r = headerRowNumber + 1; r <= worksheet.rowCount; r += 1) {
    const row = worksheet.getRow(r);

    const rawUsername = extractCellText(row.getCell(cols.username).value);
    const rawPassword = extractCellText(row.getCell(cols.password).value);
    const rawFullName = extractCellText(row.getCell(cols.fullName).value);
    const rawEmail = extractCellText(row.getCell(cols.email).value);
    const rawRole = extractCellText(row.getCell(cols.role).value);
    const rawDependencia = extractCellText(row.getCell(cols.dependencia).value);
    const rawGlobalReader = cols.globalReader ? extractCellText(row.getCell(cols.globalReader).value) : '';
    const rawActive = cols.active ? extractCellText(row.getCell(cols.active).value) : '';

    // Omitir filas completamente vacías
    if (
      !rawUsername &&
      !rawPassword &&
      !rawFullName &&
      !rawEmail &&
      !rawRole &&
      !rawDependencia &&
      !rawGlobalReader &&
      !rawActive
    ) {
      continue;
    }

    const errors = [];

    // 1. Usuario (Login)
    const cleanCompactUsername = rawUsername.replace(/\s+/g, '');
    const usernameDisplay = capitalizeFirstChar(cleanCompactUsername.toLowerCase());
    const usernameLogin = cleanCompactUsername.toLowerCase();

    if (!usernameLogin) {
      errors.push('Falta el Usuario (Login).');
    } else if (/\s/.test(rawUsername)) {
      errors.push('El Usuario (Login) no debe contener espacios.');
    } else if (usernameLogin.length < 3) {
      errors.push('El Usuario (Login) debe tener al menos 3 caracteres.');
    }

    if (usernameLogin) {
      if (seenUsernamesInFile.has(usernameLogin)) {
        errors.push(`Usuario duplicado dentro del mismo Excel (ver fila ${seenUsernamesInFile.get(usernameLogin)}).`);
      } else {
        seenUsernamesInFile.set(usernameLogin, r);
      }
    }

    const existingUser = usernameLogin ? existingByUsername.get(usernameLogin) : null;
    let action = 'create';

    if (existingUser) {
      if (!updateExisting) {
        errors.push(`El usuario @${usernameLogin} ya existe en el sistema.`);
      } else {
        action = 'update';
      }
    }

    // 2. Contraseña
    const normalizedPassword = capitalizePassword ? capitalizeFirstChar(rawPassword) : rawPassword;
    if (action === 'create') {
      if (!normalizedPassword) {
        errors.push('Falta la Contraseña.');
      } else if (normalizedPassword.length < 6) {
        errors.push('La Contraseña debe tener mínimo 6 caracteres.');
      }
    } else if (normalizedPassword && normalizedPassword.length < 6) {
      errors.push('La nueva Contraseña debe tener mínimo 6 caracteres.');
    }

    // 3. Nombre Completo (Siempre Primera Letra En Mayúscula en cada palabra)
    const fullName = toTitleCaseWords(rawFullName);
    if (!fullName) {
      errors.push('Falta el Nombre Completo.');
    }

    // 4. Correo Institucional
    const email = rawEmail ? rawEmail.trim().toLowerCase() : '';
    const emailDisplay = email ? capitalizeFirstChar(email) : '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`El correo "${rawEmail}" no tiene un formato válido.`);
    }

    // 5. Rol
    const parsedRole = parseRoleValue(rawRole);
    if (!parsedRole.valid) {
      errors.push(`Rol "${rawRole}" no válido (use Funcionario, Lector o Admin).`);
    }
    const role = parsedRole.role || ROLES.FUNCIONARIO;

    // 6. Dependencia (Coincidencia con catálogo o creación con Primera Letra En Mayúscula)
    const depMatch = findMatchingDependencia(rawDependencia, existingDependencias);
    let dependenciaId = null;
    let dependenciaNombre = 'Sin Dependencia';
    let isNewDependencia = false;

    if (!depMatch.isBlank) {
      if (depMatch.matched) {
        dependenciaId = depMatch.matched._id;
        dependenciaNombre = depMatch.matched.nombre;
      } else {
        const formattedNewDep = toTitleCaseWords(rawDependencia, { preserveUpperAcronyms: true });
        const depKey = stripAccentsLower(formattedNewDep);
        if (autoCreateDependencias) {
          if (!pendingNewDependencias.has(depKey)) {
            pendingNewDependencias.set(depKey, formattedNewDep);
          }
          dependenciaNombre = pendingNewDependencias.get(depKey);
          isNewDependencia = true;
        } else {
          dependenciaNombre = formattedNewDep;
          errors.push(`La dependencia "${formattedNewDep}" no existe en el catálogo.`);
        }
      }
    }

    // 7. Lector Global y Estado Activo
    const parsedGlobal = parseBooleanSiNo(rawGlobalReader, true);
    if (!parsedGlobal.valid) {
      errors.push(`Valor "${rawGlobalReader}" inválido en Lector Global (use Sí o No).`);
    }

    const parsedActive = parseBooleanSiNo(rawActive, true);
    if (!parsedActive.valid) {
      errors.push(`Valor "${rawActive}" inválido en Activo (use Sí o No).`);
    }

    // Protección: no permitir que el admin con sesión activa se desactive o quite privilegios a sí mismo
    if (
      action === 'update' &&
      existingUser &&
      currentAdminId &&
      String(existingUser._id) === String(currentAdminId)
    ) {
      if (!parsedActive.value || role !== ROLES.ADMIN) {
        errors.push('No puede quitarse rol Admin ni desactivar su propia cuenta actual.');
      }
    }

    rows.push({
      rowNumber: r,
      action,
      valid: errors.length === 0,
      errors,
      username: usernameLogin,
      usernameDisplay,
      password: normalizedPassword,
      hasPassword: Boolean(normalizedPassword),
      fullName,
      email,
      emailDisplay,
      role,
      roleLabel: formatRoleLabel(role),
      dependenciaId,
      dependenciaNombre,
      isNewDependencia,
      globalReader: parsedGlobal.value,
      globalReaderLabel: parsedGlobal.value ? 'Sí' : 'No',
      active: parsedActive.value,
      activeLabel: parsedActive.value ? 'Sí' : 'No',
      existingUserId: existingUser ? existingUser._id : null,
    });
  }

  const validRows = rows.filter((item) => item.valid);
  const createCount = validRows.filter((item) => item.action === 'create').length;
  const updateCount = validRows.filter((item) => item.action === 'update').length;
  const errorCount = rows.length - validRows.length;

  // Solo contar dependencias nuevas que estén en filas válidas
  const validNewDepsSet = new Set();
  validRows.forEach((item) => {
    if (item.isNewDependencia && item.dependenciaNombre) {
      validNewDepsSet.add(item.dependenciaNombre);
    }
  });

  return {
    rows,
    summary: {
      totalRows: rows.length,
      validCount: validRows.length,
      createCount,
      updateCount,
      errorCount,
      newDependencias: Array.from(validNewDepsSet),
    },
  };
}

module.exports = {
  toTitleCaseWords,
  capitalizeFirstChar,
  stripAccentsLower,
  buildUsersTemplateBuffer,
  parseAndNormalizeUsersExcel,
};
