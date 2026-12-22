import React, { useEffect, useState } from 'react';
import { Save, Mail, HardDrive, ShieldCheck, Globe, Send, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

export default function ConfiguracionPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testingGoogle, setTestingGoogle] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [form, setForm] = useState({
    entidadNombre: '',
    publicBaseUrl: '',
    requireEmailOtp: false,
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    hasSmtpPass: false,
    smtpFrom: '',
    googleEnabled: false,
    googleRootFolderId: '',
    googleServiceAccountJson: '',
    hasGoogleCredentials: false,
    serviceAccountEmail: '',
    textoConsentimientoLegal: '',
  });

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/settings');
      setForm((prev) => ({
        ...prev,
        ...res.data.settings,
        smtpPass: '',
        googleServiceAccountJson: '',
      }));
    } catch (err) {
      console.error('Error cargando configuración:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await api.put('/admin/settings', form);
      setMsg({ type: 'ok', text: res.data.message });
      await loadSettings();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err.response?.data?.message || 'Error guardando configuración.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestSmtp = async () => {
    setTestingSmtp(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await api.post('/admin/settings/test-smtp', {
        ...form,
        targetEmail: testEmailTarget || undefined,
      });
      setMsg({ type: 'ok', text: res.data.message });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err.response?.data?.message || 'Error probando conexión SMTP.',
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleTestGoogle = async () => {
    setTestingGoogle(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await api.post('/admin/settings/test-google', {
        googleServiceAccountJson: form.googleServiceAccountJson,
        googleRootFolderId: form.googleRootFolderId,
      });
      setMsg({ type: 'ok', text: res.data.message });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err.response?.data?.message || 'Error probando Google Drive.',
      });
    } finally {
      setTestingGoogle(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
        Cargando parámetros del sistema...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Configuración General del Sistema
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Administre la verificación OTP por correo, la integración automática con Google Drive /
            Sheets, la URL pública para códigos QR y el texto jurídico de firma electrónica.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-inst-teal-600 hover:from-brand-700 hover:to-inst-teal-700 text-white text-sm font-bold shadow-lg shadow-brand-600/20 transition cursor-pointer shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Guardando...' : 'Guardar Configuración'}
        </button>
      </div>

      {msg.text && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border ${
            msg.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* 1. URL Pública y Entidad */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Globe className="w-5 h-5 text-brand-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Dominio / IP Pública para Enlaces y Códigos QR
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nombre de la Entidad
            </label>
            <input
              type="text"
              value={form.entidadNombre}
              onChange={(e) => setForm({ ...form, entidadNombre: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              URL Base Pública (ej. http://TU_IP_PUBLICA:8085 o https://asistencia.dominio.gov.co)
            </label>
            <input
              type="text"
              placeholder="Automático según navegador si se deja vacío"
              value={form.publicBaseUrl}
              onChange={(e) => setForm({ ...form, publicBaseUrl: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
        </div>
      </div>

      {/* 2. Verificación OTP por Correo (SMTP) */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-inst-teal-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Verificación de Firma por Correo Electrónico (Código OTP 6 Dígitos)
              </h2>
              <p className="text-xs text-slate-500">
                Valida que el correo pertenece al asistente antes de estampar la firma electrónica.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-inst-teal-50 border border-inst-teal-200 text-xs font-extrabold text-inst-teal-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.requireEmailOtp}
              onChange={(e) => setForm({ ...form, requireEmailOtp: e.target.checked })}
              className="rounded accent-inst-teal-600 text-inst-teal-600"
            />
            Exigir código OTP globalmente
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Servidor SMTP (ej. smtp.gmail.com / smtp.office365.com)
            </label>
            <input
              type="text"
              value={form.smtpHost}
              onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Puerto SMTP</label>
            <input
              type="number"
              value={form.smtpPort}
              onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Usuario SMTP</label>
            <input
              type="text"
              value={form.smtpUser}
              onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Contraseña / App Password {form.hasSmtpPass ? '(Guardada ✓)' : ''}
            </label>
            <input
              type="password"
              placeholder={form.hasSmtpPass ? '•••••••• (dejar vacío para conservar)' : 'Contraseña SMTP'}
              value={form.smtpPass}
              onChange={(e) => setForm({ ...form, smtpPass: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Remitente (From)</label>
            <input
              type="text"
              value={form.smtpFrom}
              onChange={(e) => setForm({ ...form, smtpFrom: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={form.smtpSecure}
              onChange={(e) => setForm({ ...form, smtpSecure: e.target.checked })}
              className="rounded accent-brand-600 text-brand-600"
            />
            Usar SSL directo (puerto 465)
          </label>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input
              type="email"
              placeholder="Correo destino para prueba..."
              value={testEmailTarget}
              onChange={(e) => setTestEmailTarget(e.target.value)}
              className="flex-1 sm:flex-initial min-w-0 px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
            />
            <button
              type="button"
              onClick={handleTestSmtp}
              disabled={testingSmtp}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#053826] text-white hover:bg-[#042b1d] cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              {testingSmtp ? 'Probando...' : 'Probar SMTP'}
            </button>
          </div>
        </div>
      </div>

      {/* 3. Google Drive y Google Sheets */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Sincronización Automática con Google Drive & Google Sheets
              </h2>
              <p className="text-xs text-slate-500">
                Crea subcarpetas por Dependencia, genera la Hoja de Cálculo por capacitación y sube el
                PDF firmado al cerrar.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.googleEnabled}
              onChange={(e) => setForm({ ...form, googleEnabled: e.target.checked })}
              className="rounded text-emerald-600"
            />
            Activar Google Drive / Sheets
          </label>
        </div>

        {form.hasGoogleCredentials && (
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Service Account configurada: <strong className="font-mono">{form.serviceAccountEmail}</strong>{' '}
              (comparta su carpeta raíz de Google Drive como Editor con este correo).
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            ID de la Carpeta Raíz en Google Drive
          </label>
          <input
            type="text"
            placeholder="Ej. 1AbCdEfGhIjKlMnOpQrStUvWxYz123456"
            value={form.googleRootFolderId}
            onChange={(e) => setForm({ ...form, googleRootFolderId: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            JSON de Credenciales Google Service Account{' '}
            {form.hasGoogleCredentials ? '(Pegar nuevo JSON solo si desea reemplazarlo)' : ''}
          </label>
          <textarea
            rows={4}
            placeholder='{"type": "service_account", "project_id": "...", "private_key": "...", "client_email": "..."}'
            value={form.googleServiceAccountJson}
            onChange={(e) => setForm({ ...form, googleServiceAccountJson: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleTestGoogle}
            disabled={testingGoogle}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            {testingGoogle ? 'Verificando acceso a Drive...' : 'Probar Conexión con Google Drive'}
          </button>
        </div>
      </div>

      {/* 4. Consentimiento Jurídico */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-brand-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Declaración de Consentimiento de Firma Electrónica y Tratamiento de Datos
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Este texto aparece como casilla obligatoria en el formulario público y queda estampado en el
          registro de auditoría de cada firmante.
        </p>
        <textarea
          rows={3}
          required
          value={form.textoConsentimientoLegal}
          onChange={(e) => setForm({ ...form, textoConsentimientoLegal: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs leading-relaxed"
        />
      </div>
    </form>
  );
}
