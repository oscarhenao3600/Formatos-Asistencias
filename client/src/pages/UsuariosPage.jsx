import React, { useEffect, useRef, useState } from 'react';
import {
  UserPlus,
  Edit2,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  X,
  Download,
  FileSpreadsheet,
  Upload,
  AlertCircle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export default function UsuariosPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [dependencias, setDependencias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Estados para Cargue Masivo Excel
  const fileInputRef = useRef(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkFileBase64, setBulkFileBase64] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [bulkOptions, setBulkOptions] = useState({
    autoCreateDependencias: true,
    updateExisting: false,
    capitalizePassword: false,
  });
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkResult, setBulkResult] = useState(null);
  const [bulkError, setBulkError] = useState('');

  const [form, setForm] = useState({
    username: '',
    fullName: '',
    email: '',
    password: '',
    role: 'funcionario',
    dependenciaId: '',
    globalReader: true,
    active: true,
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uRes, dRes] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/dependencias'),
      ]);
      setUsers(uRes.data.users || []);
      setDependencias(dRes.data.dependencias || []);
    } catch (err) {
      console.error('Error cargando usuarios:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const res = await api.get('/admin/users/bulk-template', {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'Formato_Cargue_Masivo_Usuarios.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error descargando plantilla Excel:', err);
      setBulkError('No se pudo descargar el formato Excel. Intente nuevamente.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const runBulkPreview = async (base64Data, opts) => {
    if (!base64Data) return;
    setBulkPreviewLoading(true);
    setBulkError('');
    setBulkResult(null);
    try {
      const res = await api.post('/admin/users/bulk-excel', {
        fileBase64: base64Data,
        dryRun: true,
        ...opts,
      });
      setBulkPreview(res.data);
    } catch (err) {
      setBulkPreview(null);
      setBulkError(
        err.response?.data?.message || 'No fue posible analizar el archivo Excel seleccionado.'
      );
    } finally {
      setBulkPreviewLoading(false);
    }
  };

  const openBulkModal = () => {
    setBulkFile(null);
    setBulkFileBase64('');
    setBulkPreview(null);
    setBulkResult(null);
    setBulkError('');
    setBulkModalOpen(true);
  };

  const handleSelectBulkFile = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setBulkError('Por favor seleccione un archivo en formato Excel (.xlsx).');
      return;
    }
    setBulkError('');
    setBulkResult(null);
    setBulkFile(file);
    try {
      const base64 = await readFileAsBase64(file);
      setBulkFileBase64(base64);
      await runBulkPreview(base64, bulkOptions);
    } catch (err) {
      setBulkError(err.message || 'Error leyendo el archivo.');
    }
  };

  const handleToggleBulkOption = async (key, checked) => {
    const updated = { ...bulkOptions, [key]: checked };
    setBulkOptions(updated);
    if (bulkFileBase64 && !bulkResult) {
      await runBulkPreview(bulkFileBase64, updated);
    }
  };

  const handleConfirmBulkImport = async () => {
    if (!bulkFileBase64) return;
    setBulkImporting(true);
    setBulkError('');
    try {
      const res = await api.post('/admin/users/bulk-excel', {
        fileBase64: bulkFileBase64,
        dryRun: false,
        ...bulkOptions,
      });
      setBulkResult(res.data);
      setBulkPreview(res.data);
      await loadAll();
    } catch (err) {
      setBulkError(err.response?.data?.message || 'Error ejecutando el cargue masivo.');
    } finally {
      setBulkImporting(false);
    }
  };

  const resetBulkFile = () => {
    setBulkFile(null);
    setBulkFileBase64('');
    setBulkPreview(null);
    setBulkResult(null);
    setBulkError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openCreate = () => {
    setEditingUser(null);
    setError('');
    setForm({
      username: '',
      fullName: '',
      email: '',
      password: '',
      role: 'funcionario',
      dependenciaId: dependencias[0]?._id || '',
      globalReader: true,
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setError('');
    setForm({
      username: u.username,
      fullName: u.fullName,
      email: u.email || '',
      password: '',
      role: u.role,
      dependenciaId: u.dependencia?._id || '',
      globalReader: u.globalReader !== false,
      active: u.active !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editingUser) {
        await api.put(`/admin/users/${editingUser._id}`, form);
      } else {
        await api.post('/admin/users', form);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Error guardando usuario.');
    } finally {
      setSaving(false);
    }
  };

  const requestDelete = (u) => {
    setDeleteError('');
    setDeleteTarget(u);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/admin/users/${deleteTarget._id}`);
      setDeleteTarget(null);
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'No se pudo eliminar el usuario.');
    } finally {
      setDeleting(false);
    }
  };

  const roleBadge = (role) => {
    if (role === 'admin') return 'bg-inst-teal-50 text-inst-teal-800 border-inst-teal-200';
    if (role === 'funcionario') return 'bg-brand-50 text-brand-800 border-brand-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  const isSelf = (u) => u && currentUser && String(u._id) === String(currentUser.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Gestión de Usuarios y Roles
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure cuentas <strong>Admin</strong> (acceso total), <strong>Funcionario</strong>{' '}
            (crea y gestiona solo sus propias actividades) y <strong>Lector</strong> (consulta PDFs
            firmados por dependencia).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={downloadingTemplate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white hover:bg-inst-teal-50/60 text-slate-800 border border-slate-200 hover:border-inst-teal-300 text-sm font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4 text-inst-teal-600" />
            {downloadingTemplate ? 'Descargando...' : 'Descargar Formato'}
          </button>

          <button
            type="button"
            onClick={openBulkModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-inst-teal-600 hover:bg-inst-teal-700 text-white text-sm font-bold shadow-md shadow-inst-teal-600/20 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Cargue Masivo Excel
          </button>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-md shadow-brand-600/20 transition cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Nuevo Usuario
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Cargando usuarios...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Nombre / Usuario</th>
                  <th className="py-3.5 px-4">Rol y Alcance</th>
                  <th className="py-3.5 px-4">Dependencia Asignada</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-5">
                      <div className="font-extrabold text-sm text-slate-900">{u.fullName}</div>
                      <div className="font-mono text-slate-500">
                        @{u.username} {u.email ? `· ${u.email}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 font-bold uppercase text-[11px] px-2.5 py-1 rounded-lg border ${roleBadge(
                          u.role
                        )}`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {u.role}
                      </span>
                      {u.role === 'lector' && (
                        <div className="text-[11px] text-slate-500 mt-1">
                          {u.globalReader
                            ? 'Ve PDFs de todas las dependencias'
                            : 'Restringido a su dependencia'}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {u.dependencia?.nombre || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      {u.active ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                          <XCircle className="w-4 h-4" />
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        {!isSelf(u) && (
                          <button
                            onClick={() => requestDelete(u)}
                            title="Eliminar usuario"
                            className="p-1.5 rounded-xl text-rose-600 bg-rose-50 border border-rose-200/70 hover:bg-rose-100 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Cargue Masivo de Usuarios desde Excel */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold uppercase tracking-wide mb-2">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Importación Masiva (.xlsx)
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  Cargue Masivo de Usuarios en Excel
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Descargue la plantilla oficial con listas desplegables y cárguela aquí para crear
                  múltiples usuarios en un solo paso.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Paso 1: Descargar Formato + Regla Primera Letra en Mayúscula */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              <div className="space-y-1">
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-inst-teal-600 shrink-0" />
                  1. Formato Oficial con Listas Desplegables y Normalización Automática
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Incluye las <strong>dependencias actuales</strong> y los <strong>roles</strong>{' '}
                  para evitar errores de digitación. Todo texto escrito en el archivo se normaliza
                  automáticamente con <strong>Primera Letra en Mayúscula</strong>.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-inst-teal-600 hover:bg-inst-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {downloadingTemplate ? 'Generando...' : 'Descargar Formato Excel'}
              </button>
            </div>

            {/* Opciones de procesamiento */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50/70 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={bulkOptions.autoCreateDependencias}
                  onChange={(e) =>
                    handleToggleBulkOption('autoCreateDependencias', e.target.checked)
                  }
                  className="mt-0.5 rounded accent-brand-600 text-brand-600"
                />
                <span className="text-slate-700">
                  <strong className="block text-slate-900">Crear dependencias nuevas</strong>
                  Si escribe una dependencia no registrada, la crea con primera letra en mayúscula.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50/70 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={bulkOptions.updateExisting}
                  onChange={(e) => handleToggleBulkOption('updateExisting', e.target.checked)}
                  className="mt-0.5 rounded accent-brand-600 text-brand-600"
                />
                <span className="text-slate-700">
                  <strong className="block text-slate-900">Actualizar existentes</strong>
                  Si el usuario (login) ya existe, actualiza sus datos en vez de omitirlo.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50/70 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={bulkOptions.capitalizePassword}
                  onChange={(e) => handleToggleBulkOption('capitalizePassword', e.target.checked)}
                  className="mt-0.5 rounded accent-brand-600 text-brand-600"
                />
                <span className="text-slate-700">
                  <strong className="block text-slate-900">Mayúscula inicial en clave</strong>
                  Forzar primera letra en mayúscula también en la columna Contraseña.
                </span>
              </label>
            </div>

            {/* Paso 2: Zona para subir archivo Excel */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => handleSelectBulkFile(e.target.files?.[0])}
              />

              {!bulkFile ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const dropped = e.dataTransfer?.files?.[0];
                    if (dropped) handleSelectBulkFile(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-7 text-center transition cursor-pointer ${
                    dragActive
                      ? 'border-emerald-500 bg-emerald-50/60'
                      : 'border-slate-300 hover:border-emerald-500 hover:bg-slate-50'
                  }`}
                >
                  <Upload className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <div className="text-sm font-extrabold text-slate-900">
                    2. Haga clic aquí o arrastre su archivo Excel (.xlsx)
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Se mostrará una vista previa validada antes de crear los usuarios.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {bulkFile.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {(bulkFile.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={resetBulkFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Cambiar archivo
                  </button>
                </div>
              )}
            </div>

            {bulkPreviewLoading && (
              <div className="p-6 text-center text-xs sm:text-sm font-semibold text-slate-500">
                Analizando y normalizando filas del archivo Excel...
              </div>
            )}

            {bulkError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bulkError}</span>
              </div>
            )}

            {bulkResult && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-bold text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div>{bulkResult.message}</div>
                  <div className="text-xs font-normal text-emerald-800 mt-0.5">
                    El listado de usuarios ya fue actualizado en el panel administrativo.
                  </div>
                </div>
              </div>
            )}

            {/* Resumen y tabla de vista previa */}
            {bulkPreview && !bulkPreviewLoading && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-3 py-1 rounded-xl bg-slate-100 text-slate-800 font-bold">
                    Filas leídas: {bulkPreview.summary?.totalRows || 0}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                    Válidas para importar: {bulkPreview.summary?.validCount || 0}
                  </span>
                  {(bulkPreview.summary?.errorCount || 0) > 0 && (
                    <span className="px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                      Con errores / omitidas: {bulkPreview.summary.errorCount}
                    </span>
                  )}
                  {(bulkPreview.summary?.newDependencias?.length || 0) > 0 && (
                    <span className="px-3 py-1 rounded-xl bg-inst-teal-50 border border-inst-teal-200 text-inst-teal-800 font-bold">
                      Dependencias nuevas: {bulkPreview.summary.newDependencias.length}
                    </span>
                  )}
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-500">
                        <tr>
                          <th className="py-2.5 px-3">Fila</th>
                          <th className="py-2.5 px-3">Nombre Normalizado</th>
                          <th className="py-2.5 px-3">Usuario / Correo</th>
                          <th className="py-2.5 px-3">Rol</th>
                          <th className="py-2.5 px-3">Dependencia</th>
                          <th className="py-2.5 px-3">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(bulkPreview.rows || []).map((r) => (
                          <tr
                            key={r.rowNumber}
                            className={r.valid ? 'hover:bg-slate-50/70' : 'bg-rose-50/40'}
                          >
                            <td className="py-2.5 px-3 font-mono text-slate-500">#{r.rowNumber}</td>
                            <td className="py-2.5 px-3 font-bold text-slate-900">
                              {r.fullName || '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-mono font-semibold text-slate-800">
                                {r.username ? `@${r.username}` : '—'}
                              </div>
                              {r.email && <div className="text-slate-500">{r.email}</div>}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-md border font-bold text-[11px] ${roleBadge(
                                  r.role
                                )}`}
                              >
                                {r.roleLabel}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <span>{r.dependenciaNombre}</span>
                              {r.isNewDependencia && (
                                <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded bg-inst-teal-50 text-inst-teal-700 border border-inst-teal-200 text-[10px] font-bold">
                                  Nueva
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {r.valid ? (
                                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  {bulkResult
                                    ? r.action === 'update'
                                      ? 'Actualizado'
                                      : 'Creado'
                                    : r.action === 'update'
                                    ? 'Listo (Actualizar)'
                                    : 'Listo para crear'}
                                </span>
                              ) : (
                                <div className="text-rose-700 font-semibold space-y-0.5">
                                  {r.errors.map((errMsg, idx) => (
                                    <div key={idx}>• {errMsg}</div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {bulkResult ? 'Cerrar' : 'Cancelar'}
              </button>

              {!bulkResult && (
                <button
                  type="button"
                  disabled={
                    bulkImporting ||
                    bulkPreviewLoading ||
                    !bulkPreview ||
                    (bulkPreview.summary?.validCount || 0) === 0
                  }
                  onClick={handleConfirmBulkImport}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Upload className="w-4 h-4" />
                  {bulkImporting
                    ? 'Importando usuarios...'
                    : `Importar ${bulkPreview?.summary?.validCount || 0} Usuario(s)`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Usuario Individual */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-extrabold text-slate-900">
                {editingUser ? `Editar Usuario @${editingUser.username}` : 'Crear Nuevo Usuario'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Usuario (Login) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingUser)}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {editingUser ? 'Nueva Contraseña (opcional)' : 'Contraseña *'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={6}
                    placeholder={editingUser ? 'Dejar vacío para no cambiar' : 'Mínimo 6 caracteres'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Correo Institucional
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Rol *</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="funcionario">Funcionario (Crea y ve solo lo suyo)</option>
                    <option value="lector">Lector (Solo PDFs firmados)</option>
                    <option value="admin">Admin (Acceso total)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dependencia
                  </label>
                  <select
                    value={form.dependenciaId}
                    onChange={(e) => setForm({ ...form, dependenciaId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Sin dependencia específica</option>
                    {dependencias.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {form.role === 'lector' && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="text-xs font-extrabold text-amber-900">
                    Alcance del Lector en Repositorio de PDFs Firmados
                  </div>
                  <label className="flex items-center gap-2 text-xs text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.globalReader}
                      onChange={(e) => setForm({ ...form, globalReader: e.target.checked })}
                      className="rounded accent-brand-600 text-brand-600"
                    />
                    <span>
                      Permitir consultar PDFs firmados de <strong>todas las dependencias</strong>{' '}
                      (clasificados por carpeta). Si se desmarca, solo verá los PDFs de su dependencia.
                    </span>
                  </label>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="rounded accent-brand-600 text-brand-600"
                />
                Cuenta activa para iniciar sesión
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div>
                  {editingUser && !isSelf(editingUser) && (
                    <button
                      type="button"
                      onClick={() => requestDelete(editingUser)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Eliminar
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl text-sm font-bold bg-brand-600 text-white hover:bg-brand-700 cursor-pointer"
                  >
                    {saving ? 'Guardando...' : 'Guardar Usuario'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Eliminar Usuario"
        description={
          deleteTarget
            ? `¿Desea eliminar permanentemente al usuario "${deleteTarget.fullName}" (@${deleteTarget.username})? Si tenía actividades creadas, quedarán conservadas bajo administración.`
            : ''
        }
        confirmLabel="Eliminar usuario"
        loading={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError('');
        }}
      />
    </div>
  );
}
