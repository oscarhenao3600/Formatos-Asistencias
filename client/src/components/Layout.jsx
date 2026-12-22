import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  FolderArchive,
  Users,
  Building2,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const ROLE_LABELS = {
  admin: {
    text: 'Administrador General',
    badge: 'bg-inst-teal-400/20 text-inst-teal-200 border-inst-teal-300/35',
  },
  funcionario: {
    text: 'Funcionario Creador',
    badge: 'bg-brand-400/20 text-brand-200 border-brand-300/35',
  },
  lector: {
    text: 'Lector / Auditor PDF',
    badge: 'bg-amber-400/20 text-amber-200 border-amber-300/35',
  },
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pwdModal, setPwdModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });

  if (!user) return null;

  const navItems = [];
  if (user.role === 'admin' || user.role === 'funcionario') {
    navItems.push({
      to: '/eventos',
      label: user.role === 'admin' ? 'Capacitaciones y Asistencias' : 'Mis Capacitaciones',
      icon: ClipboardList,
    });
  }
  navItems.push({
    to: '/repositorio-pdfs',
    label: user.role === 'lector' ? 'PDFs Firmados por Dependencia' : 'Repositorio PDFs Firmados',
    icon: FolderArchive,
  });

  if (user.role === 'admin') {
    navItems.push(
      { to: '/usuarios', label: 'Usuarios y Roles', icon: Users },
      { to: '/dependencias', label: 'Dependencias', icon: Building2 },
      { to: '/configuracion', label: 'Configuración (OTP & Drive)', icon: Settings }
    );
  }

  const roleMeta = ROLE_LABELS[user.role] || ROLE_LABELS.funcionario;

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdMsg({ type: '', text: '' });
    try {
      const res = await api.put('/auth/password', pwdForm);
      setPwdMsg({ type: 'ok', text: res.data.message });
      setPwdForm({ currentPassword: '', newPassword: '' });
      setTimeout(() => setPwdModal(false), 1200);
    } catch (err) {
      setPwdMsg({
        type: 'err',
        text: err.response?.data?.message || 'No se pudo actualizar la contraseña.',
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f8f6] flex overflow-x-hidden">
      {/* Overlay móvil */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Ejecutivo Institucional Alcaldía de Armenia */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-72 inst-dark-gradient text-slate-100 flex flex-col border-r border-white/10 shadow-xl transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo-alcaldia-armenia.png"
              alt="Alcaldía de Armenia"
              className="w-12 h-12 rounded-full object-cover ring-2 ring-white/25 shadow-lg shadow-black/30 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold tracking-tight text-white leading-tight truncate">
                Alcaldía de <span className="text-brand-300">Armenia</span>
              </h1>
              <p className="text-[11px] text-emerald-100/75 mt-0.5 font-semibold truncate">
                Asistencia Digital · SGI
              </p>
              <span className="inline-block text-[10px] font-bold text-inst-teal-200/90 tracking-tight">
                #ConMásOportunidades
              </span>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-emerald-100/70 hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tarjeta de Usuario */}
        <div className="px-4 py-4 border-b border-white/10">
          <div className="rounded-2xl bg-white/[0.07] border border-white/12 p-3.5 backdrop-blur-xs">
            <div className="text-sm font-bold text-white truncate">{user.fullName}</div>
            <div className="text-xs text-emerald-100/70 font-mono truncate">@{user.username}</div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${roleMeta.badge}`}
              >
                <ShieldCheck className="w-3 h-3" />
                {roleMeta.text}
              </span>
            </div>
            {user.dependencia && (
              <div
                className="mt-2 text-[11px] text-emerald-100/70 truncate"
                title={user.dependencia.nombre}
              >
                Dep: <span className="text-white font-medium">{user.dependencia.nombre}</span>
              </div>
            )}
          </div>
        </div>

        {/* Navegación */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-brand-600 to-inst-teal-600 text-white shadow-md shadow-black/25 ring-1 ring-white/15'
                      : 'text-emerald-100/75 hover:text-white hover:bg-white/[0.08]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Footer acciones */}
        <div className="p-4 border-t border-white/10 space-y-1.5">
          <button
            onClick={() => {
              setPwdMsg({ type: '', text: '' });
              setPwdModal(true);
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-emerald-100/75 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Cambiar mi contraseña
          </button>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:text-rose-200 hover:bg-rose-950/40 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Franja superior institucional sutil en escritorio */}
        <div className="hidden lg:block h-1 w-full bg-gradient-to-r from-brand-600 via-brand-500 to-inst-teal-600" />

        {/* Topbar móvil */}
        <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl text-slate-700 hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5">
            <img
              src="/logo-alcaldia-armenia.png"
              alt="Alcaldía de Armenia"
              className="w-8 h-8 rounded-full object-cover ring-1 ring-brand-200"
            />
            <div className="leading-tight">
              <span className="font-extrabold text-sm text-slate-900 block">
                Alcaldía de <span className="text-brand-600">Armenia</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-500 block">
                Asistencia Digital
              </span>
            </div>
          </div>
          <div className="w-8" />
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Modal Cambio de Contraseña */}
      {pwdModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Actualizar Contraseña</h3>
              <button
                onClick={() => setPwdModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contraseña actual
                </label>
                <input
                  type="password"
                  required
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nueva contraseña (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                />
              </div>
              {pwdMsg.text && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold ${
                    pwdMsg.type === 'ok'
                      ? 'bg-brand-50 text-brand-700 border border-brand-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {pwdMsg.text}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
