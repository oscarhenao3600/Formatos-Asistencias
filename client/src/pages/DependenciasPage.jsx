import React, { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, Building2, CheckCircle2, XCircle, X } from 'lucide-react';
import api from '../services/api';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

export default function DependenciasPage() {
  const [dependencias, setDependencias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [form, setForm] = useState({
    nombre: '',
    codigo: '',
    piso: 'Principal',
    correo: 'subdirecciondafi@armenia.gov.co',
    activa: true,
  });

  const loadDeps = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/dependencias');
      setDependencias(res.data.dependencias || []);
    } catch (err) {
      console.error('Error cargando dependencias:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDeps();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setError('');
    setForm({
      nombre: '',
      codigo: '',
      piso: 'Principal',
      correo: 'subdirecciondafi@armenia.gov.co',
      activa: true,
    });
    setModalOpen(true);
  };

  const openEdit = (d) => {
    setEditing(d);
    setError('');
    setForm({
      nombre: d.nombre,
      codigo: d.codigo || '',
      piso: d.piso || 'Principal',
      correo: d.correo || '',
      activa: d.activa !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await api.put(`/admin/dependencias/${editing._id}`, form);
      } else {
        await api.post('/admin/dependencias', form);
      }
      setModalOpen(false);
      await loadDeps();
    } catch (err) {
      setError(err.response?.data?.message || 'Error guardando dependencia.');
    }
  };

  const requestDelete = (dep) => {
    setDeleteError('');
    setDeleteTarget(dep);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/admin/dependencias/${deleteTarget._id}`);
      setDeleteTarget(null);
      setModalOpen(false);
      await loadDeps();
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'No se pudo eliminar la dependencia.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Catálogo de Dependencias
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Clasifica los PDFs firmados para el rol Lector, organiza subcarpetas en Google Drive y
            diligencia automáticamente el piso y correo del formato{' '}
            <code className="font-mono">R-DF-SGI-028</code>.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-md shadow-brand-600/20 transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nueva Dependencia
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Cargando dependencias...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Dependencia</th>
                  <th className="py-3.5 px-4">Código / Sigla</th>
                  <th className="py-3.5 px-4">CAM Piso</th>
                  <th className="py-3.5 px-4">Correo Pie de Página</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dependencias.map((d) => (
                  <tr key={d._id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-5 font-bold text-slate-900 flex items-center gap-2.5">
                      <Building2 className="w-4 h-4 text-brand-600 shrink-0" />
                      {d.nombre}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600">{d.codigo || '—'}</td>
                    <td className="py-3.5 px-4 text-slate-600">Piso {d.piso}</td>
                    <td className="py-3.5 px-4 text-slate-600">{d.correo}</td>
                    <td className="py-3.5 px-4">
                      {d.activa ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          Activa
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-bold text-slate-400">
                          <XCircle className="w-4 h-4" />
                          Inactiva
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(d)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          onClick={() => requestDelete(d)}
                          title="Eliminar dependencia"
                          className="p-1.5 rounded-xl text-rose-600 bg-rose-50 border border-rose-200/70 hover:bg-rose-100 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-slate-900">
                {editing ? 'Editar Dependencia' : 'Nueva Dependencia'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre de la Dependencia *
                </label>
                <input
                  type="text"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Sigla / Código</label>
                  <input
                    type="text"
                    placeholder="Ej. DAFI"
                    value={form.codigo}
                    onChange={(e) => setForm({ ...form, codigo: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Piso CAM</label>
                  <input
                    type="text"
                    placeholder="Ej. Principal o 3"
                    value={form.piso}
                    onChange={(e) => setForm({ ...form, piso: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo Institucional (Pie de página R-DF-SGI-028)
                </label>
                <input
                  type="email"
                  value={form.correo}
                  onChange={(e) => setForm({ ...form, correo: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.activa}
                  onChange={(e) => setForm({ ...form, activa: e.target.checked })}
                  className="rounded accent-brand-600 text-brand-600"
                />
                Dependencia activa en formularios
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div>
                  {editing && (
                    <button
                      type="button"
                      onClick={() => requestDelete(editing)}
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
                    className="px-5 py-2 rounded-xl text-sm font-bold bg-brand-600 text-white hover:bg-brand-700 cursor-pointer"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Eliminar Dependencia"
        description={
          deleteTarget
            ? `¿Desea eliminar permanentemente la dependencia "${deleteTarget.nombre}"? Si tiene usuarios asignados, quedarán sin dependencia.`
            : ''
        }
        confirmLabel="Eliminar dependencia"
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
