import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileCheck2, ShieldCheck, QrCode, FileSpreadsheet, Lock, User, ArrowRight } from 'lucide-react';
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
      setError(err.response?.data?.message || 'Credenciales incorrectas o servidor no disponible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:flex-row">
      {/* Panel izquierdo: Identidad institucional */}
      <div className="lg:w-7/12 relative overflow-hidden p-8 sm:p-12 lg:p-16 flex flex-col justify-between bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[28rem] h-[28rem] rounded-full bg-indigo-600/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-xl shadow-blue-600/30">
            <FileCheck2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <span className="text-xl font-extrabold tracking-tight">
              Asistencia<span className="text-blue-400">Digital</span>
            </span>
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-xl">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Control de Asistencia Virtual y{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-cyan-300">
              Firma Electrónica
            </span>
          </h1>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 backdrop-blur-xs">
              <QrCode className="w-5 h-5 text-blue-400 mb-2" />
              <div className="text-xs font-bold text-white">Link Público + QR</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                100% responsive en celular, tablet y PC
              </div>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 backdrop-blur-xs">
              <ShieldCheck className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-xs font-bold text-white">Evidencia SHA-256</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Trazo táctil, sello de tiempo e IP/OTP
              </div>
            </div>
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 backdrop-blur-xs">
              <FileSpreadsheet className="w-5 h-5 text-amber-400 mb-2" />
              <div className="text-xs font-bold text-white">PDF, Excel & Drive</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Formatos oficiales clasificados por dependencia
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Gestión digital de formatos de asistencia - Secretaría TIC - Alcaldía de Armenia - Desarrollador: Oscar Henao
        </div>
      </div>

      {/* Panel derecho: Formulario Login */}
      <div className="lg:w-5/12 bg-white flex items-center justify-center p-8 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <h2 className="text-2xl font-extrabold text-slate-900">Iniciar Sesión</h2>
            <p className="text-sm text-slate-500 mt-1">
              Ingrese con su cuenta institucional (Admin, Funcionario o Lector).
            </p>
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
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition"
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
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition"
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
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition disabled:opacity-60 cursor-pointer"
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
