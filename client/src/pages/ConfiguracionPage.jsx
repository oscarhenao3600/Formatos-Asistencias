import React, { useEffect, useRef, useState } from 'react';
import {
  Save,
  Mail,
  HardDrive,
  ShieldCheck,
  Globe,
  Send,
  CheckCircle2,
  Award,
  Upload,
  Download,
  FileText,
  Copy,
  Check,
} from 'lucide-react';
import api from '../services/api';

const CERTIFICATE_TAGS = [
  { tag: '{{NOMBRE}}', desc: 'Nombre completo del participante o ponente' },
  { tag: '{{DOCUMENTO}}', desc: 'Número de cédula / identificación' },
  { tag: '{{NIVEL_JERARQUICO}}', desc: 'Directivo, Profesional, Técnico, Asistencial o Ponente' },
  { tag: '{{CALIDAD}}', desc: 'Participante o Ponente automáticamente' },
  { tag: '{{VINCULACION}}', desc: 'Planta, Contrato o Externo' },
  { tag: '{{DEPENDENCIA}}', desc: 'Dependencia o entidad del asistente' },
  { tag: '{{ACTIVIDAD}}', desc: 'Nombre de la capacitación o actividad' },
  { tag: '{{CONVOCA}}', desc: 'Área o dependencia que convoca' },
  { tag: '{{FECHA}}', desc: 'Fecha en español (ej. 22 de diciembre de 2026)' },
  { tag: '{{HORA}}', desc: 'Hora de la actividad' },
  { tag: '{{LUGAR}}', desc: 'Lugar o plataforma virtual' },
  { tag: '{{CODIGO_VERIFICACION}}', desc: 'Código SHA-256 de evidencia electrónica' },
];

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo Word seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export default function ConfiguracionPage() {
  const certFileRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testingCertSmtp, setTestingCertSmtp] = useState(false);
  const [testingGoogle, setTestingGoogle] = useState(false);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const [copiedTag, setCopiedTag] = useState('');

  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [testCertEmailTarget, setTestCertEmailTarget] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [certMsg, setCertMsg] = useState({ type: '', text: '' });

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
    // Segunda cuenta SMTP + Plantilla Word de Certificados
    certEnabled: false,
    certSmtpHost: '',
    certSmtpPort: 587,
    certSmtpSecure: false,
    certSmtpUser: '',
    certSmtpPass: '',
    hasCertSmtpPass: false,
    certSmtpFrom: 'Certificados Alcaldía de Armenia <certificados@armenia.gov.co>',
    certEmailSubject: 'Certificado de Asistencia - {{ACTIVIDAD}}',
    certEmailBody: '',
    hasCertTemplate: false,
    certTemplateOriginalName: '',
    certTemplateUpdatedAt: null,
    certTemplatePlaceholders: [],
  });

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/settings');
      setForm((prev) => ({
        ...prev,
        ...res.data.settings,
        smtpPass: '',
        certSmtpPass: '',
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

  const handleTestCertSmtp = async () => {
    setTestingCertSmtp(true);
    setCertMsg({ type: '', text: '' });
    try {
      const res = await api.post('/admin/settings/test-cert-smtp', {
        certSmtpHost: form.certSmtpHost,
        certSmtpPort: form.certSmtpPort,
        certSmtpSecure: form.certSmtpSecure,
        certSmtpUser: form.certSmtpUser,
        certSmtpPass: form.certSmtpPass,
        certSmtpFrom: form.certSmtpFrom,
        certEmailSubject: form.certEmailSubject,
        certEmailBody: form.certEmailBody,
        targetEmail: testCertEmailTarget || undefined,
      });
      setCertMsg({ type: 'ok', text: res.data.message });
    } catch (err) {
      setCertMsg({
        type: 'err',
        text: err.response?.data?.message || 'Error probando correo SMTP de Certificados.',
      });
    } finally {
      setTestingCertSmtp(false);
    }
  };

  const handleDownloadCertDocx = async (endpoint, fallbackFilename) => {
    setDownloadingSample(true);
    setCertMsg({ type: '', text: '' });
    try {
      const res = await api.get(endpoint, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', fallbackFilename);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setCertMsg({
        type: 'err',
        text: 'No se pudo descargar la plantilla Word de certificado.',
      });
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleUploadCertTemplate = async (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setCertMsg({
        type: 'err',
        text: 'Por favor suba un archivo en formato Word (.docx).',
      });
      return;
    }

    setUploadingTemplate(true);
    setCertMsg({ type: '', text: '' });
    try {
      const fileBase64 = await readFileAsBase64(file);
      const res = await api.post('/admin/certificates/template', {
        fileName: file.name,
        fileBase64,
      });
      setForm((prev) => ({
        ...prev,
        hasCertTemplate: true,
        certTemplateOriginalName: res.data.certTemplateOriginalName,
        certTemplateUpdatedAt: res.data.certTemplateUpdatedAt,
        certTemplatePlaceholders: res.data.certTemplatePlaceholders || [],
      }));
      setCertMsg({ type: 'ok', text: res.data.message });
    } catch (err) {
      setCertMsg({
        type: 'err',
        text: err.response?.data?.message || 'Error subiendo la plantilla Word (.docx).',
      });
    } finally {
      setUploadingTemplate(false);
      if (certFileRef.current) certFileRef.current.value = '';
    }
  };

  const handleCopyTag = async (tag) => {
    try {
      await navigator.clipboard.writeText(tag);
      setCopiedTag(tag);
      setTimeout(() => setCopiedTag(''), 1600);
    } catch (_) {}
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
            Administre el envío automático de certificados, verificación OTP, Google Drive, URL
            pública para QR y consentimiento jurídico.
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

      {/* 2. ENVÍO AUTOMÁTICO DE CERTIFICADOS DE ASISTENCIA (PLANTILLA WORD + SMTP EXCLUSIVO) */}
      <div className="bg-white rounded-3xl border-2 border-brand-200/80 p-6 space-y-5 shadow-xs">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Certificados de Asistencia Automáticos (Participantes y Ponentes)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Al hacer clic en <strong>“Cerrar y Publicar PDF Firmado”</strong> en una actividad,
                el sistema rellena la plantilla Word (.docx) con los datos y Nivel Jerárquico de
                cada asistente, la convierte a PDF y la envía a su correo electrónico.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-50 border border-brand-200 text-xs font-extrabold text-brand-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.certEnabled}
              onChange={(e) => setForm({ ...form, certEnabled: e.target.checked })}
              className="rounded accent-brand-600 text-brand-600"
            />
            Enviar certificados al cerrar lista
          </label>
        </div>

        {/* Sub-bloque A: Plantilla Word (.docx) del Certificado */}
        <div className="p-4 rounded-2xl bg-[#f5f8f6] border border-slate-200 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-inst-teal-600" />
                Formato Word (.docx) del Certificado Oficial
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Descargue la plantilla base, personalícela con sus firmas o diseño en Word y súbala
                aquí. Una sola plantilla sirve para todos usando{' '}
                <code className="font-mono font-bold text-brand-800">{'{{NIVEL_JERARQUICO}}'}</code>{' '}
                o <code className="font-mono font-bold text-brand-800">{'{{CALIDAD}}'}</code>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloadingSample}
                onClick={() =>
                  handleDownloadCertDocx(
                    '/admin/certificates/sample-template',
                    'Plantilla_Base_Certificado_Alcaldia_Armenia.docx'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-inst-teal-400 text-xs font-bold text-slate-800 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-inst-teal-600" />
                Descargar Plantilla Base (.docx)
              </button>

              <input
                ref={certFileRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => handleUploadCertTemplate(e.target.files?.[0])}
              />

              <button
                type="button"
                disabled={uploadingTemplate}
                onClick={() => certFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-inst-teal-600 hover:bg-inst-teal-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploadingTemplate ? 'Subiendo...' : 'Subir Plantilla (.docx)'}
              </button>
            </div>
          </div>

          {form.hasCertTemplate ? (
            <div className="p-3 rounded-xl bg-white border border-brand-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-brand-900">
                  <CheckCircle2 className="w-4 h-4 text-brand-600 shrink-0" />
                  <span>Plantilla activa: {form.certTemplateOriginalName}</span>
                  {form.certTemplateUpdatedAt && (
                    <span className="text-[11px] font-normal text-slate-500">
                      ({new Date(form.certTemplateUpdatedAt).toLocaleString('es-CO')})
                    </span>
                  )}
                </div>
                {form.certTemplatePlaceholders?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-600">
                    <span>Etiquetas detectadas:</span>
                    {form.certTemplatePlaceholders.map((ph) => (
                      <span
                        key={ph}
                        className="font-mono font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-800 border border-brand-200"
                      >
                        {ph}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  handleDownloadCertDocx(
                    '/admin/certificates/current-template',
                    form.certTemplateOriginalName || 'Plantilla_Certificado_Activa.docx'
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar actual
              </button>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600">
              Actualmente se usará el <strong>diseño institucional base de la Alcaldía de Armenia</strong>{' '}
              hasta que suba una plantilla Word (.docx) personalizada.
            </div>
          )}

          {/* Guía rápida de etiquetas */}
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
              Etiquetas disponibles para pegar en Word (clic para copiar):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CERTIFICATE_TAGS.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  title={item.desc}
                  onClick={() => handleCopyTag(item.tag)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-mono font-bold text-slate-800 transition cursor-pointer"
                >
                  {copiedTag === item.tag ? (
                    <Check className="w-3 h-3 text-brand-600" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                  {item.tag}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sub-bloque B: Cuenta SMTP exclusiva para Certificados */}
        <div className="space-y-4 pt-1">
          <div className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Mail className="w-4 h-4 text-brand-600" />
            Cuenta de Correo SMTP Exclusiva para Envío de Certificados
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Servidor SMTP Certificados (ej. smtp.gmail.com / smtp.office365.com)
              </label>
              <input
                type="text"
                value={form.certSmtpHost}
                onChange={(e) => setForm({ ...form, certSmtpHost: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Puerto SMTP</label>
              <input
                type="number"
                value={form.certSmtpPort}
                onChange={(e) => setForm({ ...form, certSmtpPort: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo / Usuario SMTP Certificados
              </label>
              <input
                type="text"
                placeholder="certificados@armenia.gov.co"
                value={form.certSmtpUser}
                onChange={(e) => setForm({ ...form, certSmtpUser: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña / App Password {form.hasCertSmtpPass ? '(Guardada ✓)' : ''}
              </label>
              <input
                type="password"
                placeholder={
                  form.hasCertSmtpPass
                    ? '•••••••• (dejar vacío para conservar)'
                    : 'Contraseña SMTP Certificados'
                }
                value={form.certSmtpPass}
                onChange={(e) => setForm({ ...form, certSmtpPass: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre y Correo Remitente (From)
              </label>
              <input
                type="text"
                value={form.certSmtpFrom}
                onChange={(e) => setForm({ ...form, certSmtpFrom: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Asunto del Correo de Certificado (admite etiquetas como {'{{ACTIVIDAD}}'})
              </label>
              <input
                type="text"
                value={form.certEmailSubject}
                onChange={(e) => setForm({ ...form, certEmailSubject: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Mensaje del Correo (admite {'{{NOMBRE}}'}, {'{{ACTIVIDAD}}'},{' '}
                {'{{NIVEL_JERARQUICO}}'}, {'{{FECHA}}'})
              </label>
              <textarea
                rows={3}
                value={form.certEmailBody}
                onChange={(e) => setForm({ ...form, certEmailBody: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs leading-relaxed"
              />
            </div>
          </div>

          {certMsg.text && (
            <div
              className={`p-3 rounded-xl text-xs font-bold border ${
                certMsg.type === 'ok'
                  ? 'bg-brand-50 text-brand-800 border-brand-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {certMsg.text}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={form.certSmtpSecure}
                onChange={(e) => setForm({ ...form, certSmtpSecure: e.target.checked })}
                className="rounded accent-brand-600 text-brand-600"
              />
              Usar SSL directo (puerto 465)
            </label>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <input
                type="email"
                placeholder="Correo para recibir certificado PDF de prueba..."
                value={testCertEmailTarget}
                onChange={(e) => setTestCertEmailTarget(e.target.value)}
                className="flex-1 sm:flex-initial sm:w-72 min-w-0 px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={handleTestCertSmtp}
                disabled={testingCertSmtp}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#053826] text-white hover:bg-[#042b1d] cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {testingCertSmtp ? 'Enviando prueba...' : 'Enviar Certificado de Prueba'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Verificación OTP por Correo (SMTP Independiente para OTP) */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-inst-teal-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Verificación de Firma por Correo Electrónico (Código OTP 6 Dígitos)
              </h2>
              <p className="text-xs text-slate-500">
                Cuenta SMTP independiente para validar identidad antes de firmar (opcional).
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
              Servidor SMTP OTP (ej. smtp.gmail.com / smtp.office365.com)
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
              placeholder={
                form.hasSmtpPass ? '•••••••• (dejar vacío para conservar)' : 'Contraseña SMTP'
              }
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
              placeholder="Correo destino para prueba OTP..."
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

      {/* 4. Google Drive y Google Sheets */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Sincronización Automática con Google Drive & Google Sheets
              </h2>
              <p className="text-xs text-slate-500">
                Crea subcarpetas por Dependencia, genera la Hoja de Cálculo por capacitación y sube
                el PDF firmado al cerrar.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.googleEnabled}
              onChange={(e) => setForm({ ...form, googleEnabled: e.target.checked })}
              className="rounded accent-emerald-600 text-emerald-600"
            />
            Activar Google Drive / Sheets
          </label>
        </div>

        {form.hasGoogleCredentials && (
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Service Account configurada:{' '}
              <strong className="font-mono">{form.serviceAccountEmail}</strong> (comparta su carpeta
              raíz de Google Drive como Editor con este correo).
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

      {/* 5. Consentimiento Jurídico */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-brand-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Declaración de Consentimiento de Firma Electrónica y Tratamiento de Datos
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Este texto aparece como casilla obligatoria en el formulario público y queda estampado en
          el registro de auditoría de cada firmante.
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
