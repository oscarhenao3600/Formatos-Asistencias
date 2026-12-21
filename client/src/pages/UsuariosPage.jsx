import React, { useEffect, useState } from 'react';
import { UserPlus, Edit2, Trash2, ShieldCheck, CheckCircle2, XCircle, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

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
    if (role === 'admin') return 'bg-blue-50 text-blue-700 border-blue-200';
    if (role === 'funcionario') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  const isSelf = (u) => u && currentUser && String(u._id) === String(currentUser.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md shadow-blue-600/20 transition cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Nuevo Usuario
        </button>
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

      {/* Modal Crear / Editar Usuario */}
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
                      className="rounded text-blue-600"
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
                  className="rounded text-blue-600"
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
                    className="px-5 py-2 rounded-xl text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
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
