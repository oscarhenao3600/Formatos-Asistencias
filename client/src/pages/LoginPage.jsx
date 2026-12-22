import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, QrCode, FileSpreadsheet, Lock, User, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedUser = await login(username, password);
      if (loggedUser.role === 'lector') {
        navigate('/repositorio-pdfs');
      } else {
        navigate('/eventos');
      }
    } catch (err) {
      setError(
        err.response?.data?.message || 'Credenciales incorrectas o servidor no disponible.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#031f16] flex flex-col lg:flex-row">
      {/* Panel izquierdo: Identidad institucional Alcaldía de Armenia */}
      <div className="lg:w-7/12 relative overflow-hidden p-8 sm:p-12 lg:p-16 flex flex-col justify-between inst-dark-gradient text-white">
        <div className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-brand-500/25 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-inst-teal-500/25 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-4">
          <img
            src="/logo-alcaldia-armenia.png"
            alt="Logo Alcaldía de Armenia"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover ring-2 ring-white/25 shadow-2xl shadow-black/40 shrink-0"
          />
          <div>
            <div className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/12 border border-white/15 text-[11px] font-bold tracking-wide text-brand-200 mb-1">
              #ConMásOportunidades
            </div>
            <div className="text-xl sm:text-2xl font-extrabold tracking-tight leading-none">
              Alcaldía de <span className="text-brand-300">Armenia</span>
            </div>
            <div className="text-xs text-emerald-100/75 font-medium mt-1">
              Sistema Institucional de Asistencia Digital · SGI & DAFI
            </div>
          </div>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Control de Asistencia Virtual y{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-300 via-emerald-200 to-inst-teal-300">
              Firma Electrónica
            </span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-emerald-100/80 leading-relaxed">
            Plataforma oficial para la gestión digital de capacitaciones, reuniones y formatos
            controlados con trazabilidad criptográfica.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-2xl bg-white/[0.07] border border-white/12 p-4 backdrop-blur-xs">
              <QrCode className="w-5 h-5 text-brand-300 mb-2" />
              <div className="text-xs font-bold text-white">Link Público + QR</div>
              <div className="text-[11px] text-emerald-100/70 mt-0.5">
                100% adaptable en celular, tablet y PC
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.07] border border-white/12 p-4 backdrop-blur-xs">
              <ShieldCheck className="w-5 h-5 text-inst-teal-300 mb-2" />
              <div className="text-xs font-bold text-white">Evidencia SHA-256</div>
              <div className="text-[11px] text-emerald-100/70 mt-0.5">
                Trazo táctil, sello de tiempo e IP/OTP
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.07] border border-white/12 p-4 backdrop-blur-xs">
              <FileSpreadsheet className="w-5 h-5 text-amber-300 mb-2" />
              <div className="text-xs font-bold text-white">PDF, Excel & Drive</div>
              <div className="text-[11px] text-emerald-100/70 mt-0.5">
                Formatos oficiales clasificados por dependencia
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-emerald-100/65">
          Gestión digital de formatos de asistencia · Secretaría TIC · Alcaldía de Armenia ·
          Desarrollador: Oscar Henao
        </div>
      </div>

      {/* Panel derecho: Formulario Login */}
      <div className="lg:w-5/12 bg-white flex items-center justify-center p-8 sm:p-12 relative">
        <div className="hidden lg:block absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-brand-600 via-brand-500 to-inst-teal-600" />

        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3.5">
            <img
              src="/logo-alcaldia-armenia.png"
              alt="Escudo Alcaldía de Armenia"
              className="w-12 h-12 rounded-full object-cover ring-2 ring-brand-100 shadow-md shrink-0"
            />
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">Iniciar Sesión</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Ingrese con su cuenta institucional (Admin, Funcionario o Lector).
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Usuario
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="ej. admin"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-transparent transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-transparent transition"
                />
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-gradient-to-r from-brand-600 to-inst-teal-600 hover:from-brand-700 hover:to-inst-teal-700 text-white font-bold text-sm shadow-lg shadow-brand-600/25 transition disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Validando credenciales...' : 'Ingresar al Panel'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
