import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  QrCode,
  FileText,
  FileSpreadsheet,
  FileDown,
  Lock,
  Unlock,
  RefreshCw,
  ShieldCheck,
  ExternalLink,
  MailCheck,
  Calendar,
  Clock,
  MapPin,
  Building2,
  Trash2,
  Award,
  Send,
} from 'lucide-react';
import api, { buildDocumentUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import QrShareModal from '../components/QrShareModal';
import PdfPreviewModal from '../components/PdfPreviewModal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

const NIVEL_LABELS = {
  DIRECTIVO: 'Directivo',
  PROFESIONAL: 'Profesional',
  TECNICO: 'Técnico',
  ASISTENCIAL: 'Asistencial',
  PONENTE: 'Ponente',
};

export default function EventoDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [closing, setClosing] = useState(false);
  const [sendingCerts, setSendingCerts] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [confirmDeleteEvento, setConfirmDeleteEvento] = useState(false);
  const [deleteAsistenteTarget, setDeleteAsistenteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchDetail = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get(`/eventos/${id}`);
      setData(res.data);
    } catch (err) {
      console.error('Error cargando detalle:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail(false);
  }, [id]);

  useEffect(() => {
    const isOpenState = data?.evento?.estado === 'ABIERTO' && autoRefresh;
    const isSendingCerts = data?.evento?.certStatus === 'ENVIANDO';
    if (!isOpenState && !isSendingCerts) return;
    const timer = setInterval(
      () => {
        fetchDetail(true);
      },
      isSendingCerts ? 3000 : 7000
    );
    return () => clearInterval(timer);
  }, [autoRefresh, data?.evento?.estado, data?.evento?.certStatus, id]);

  const handleCloseEvento = async () => {
    const certNote = data?.certEnabled
      ? ' Además, se generarán y enviarán automáticamente los certificados PDF por correo a cada participante y ponente.'
      : '';
    if (
      !window.confirm(
        `¿Desea cerrar esta lista de asistencia y generar el PDF oficial firmado? Una vez cerrado, quedará publicado para consulta y auditoría.${certNote}`
      )
    ) {
      return;
    }
    setClosing(true);
    setActionMsg('');
    try {
      const res = await api.post(`/eventos/${id}/cerrar`);
      setActionMsg(res.data.message);
      await fetchDetail(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Error al cerrar y generar PDF.');
    } finally {
      setClosing(false);
    }
  };

  const handleSendCertificates = async (onlyPending = false) => {
    setSendingCerts(true);
    setActionMsg('');
    try {
      const res = await api.post(`/eventos/${id}/enviar-certificados`, { onlyPending });
      setActionMsg(res.data.message);
      await fetchDetail(true);
    } catch (err) {
      alert(err.response?.data?.message || 'No se pudo iniciar el envío de certificados.');
    } finally {
      setSendingCerts(false);
    }
  };

  const handleReopenEvento = async () => {
    if (!window.confirm('¿Desea reabrir el formulario para permitir nuevas firmas?')) return;
    try {
      const res = await api.post(`/eventos/${id}/reabrir`);
      setActionMsg(res.data.message);
      await fetchDetail(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Error al reabrir evento.');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
        Cargando centro de control del evento...
      </div>
    );
  }

  if (!data || !data.evento) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
        <p className="text-slate-700 font-bold">No se encontró el evento o no tiene acceso.</p>
        <Link to="/eventos" className="text-brand-600 text-sm font-semibold mt-2 inline-block">
          Volver al listado
        </Link>
      </div>
    );
  }

  const { evento, asistentes, formatMeta, effectiveOtpRequired, publicBaseUrl } = data;
  const isOpen = evento.estado === 'ABIERTO';
  const isCap = evento.tipoFormato === 'CAPACITACION';

  return (
    <div className="space-y-6">
      {/* Navegación superior */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/eventos"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-brand-700"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a Capacitaciones y Asistencias
        </Link>

        {isOpen && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded accent-brand-600 text-brand-600"
            />
            Actualización en tiempo real (cada 7s)
          </label>
        )}
      </div>

      {/* Tarjeta principal del Evento */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-7 min-w-0">
        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-inst-teal-50 text-inst-teal-800 border border-inst-teal-200">
              {formatMeta?.codigo} · v{formatMeta?.version}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${
                isOpen
                  ? 'bg-brand-50 text-brand-700 border border-brand-200'
                  : 'bg-slate-100 text-slate-800 border border-slate-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isOpen ? 'bg-brand-500 animate-pulse' : 'bg-slate-600'
                }`}
              />
              {isOpen ? 'Recibiendo Firmas en Vivo' : 'Cerrado y Firmado Oficialmente'}
            </span>
            {effectiveOtpRequired && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-inst-teal-50 text-inst-teal-700 border border-inst-teal-200">
                <MailCheck className="w-3.5 h-3.5" />
                Verificación OTP por Correo Activa
              </span>
            )}
          </div>

          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 leading-tight break-words">
            {evento.actividad}
          </h1>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <Building2 className="w-4 h-4 text-brand-600 shrink-0" />
              <span className="break-words">{evento.dependencia?.nombre || evento.convoca}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              {evento.fecha}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              {evento.hora}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="break-words">{evento.lugar}</span>
            </span>
          </div>

          {evento.pdfHashSha256 && (
            <div className="inline-flex max-w-full items-start sm:items-center gap-2 text-[11px] font-mono bg-slate-50 border border-slate-200 text-slate-600 px-3 py-1.5 rounded-xl">
              <ShieldCheck className="w-4 h-4 text-brand-600 shrink-0 mt-0.5 sm:mt-0" />
              <span className="break-all">
                Integridad PDF SHA-256: <strong>{evento.pdfHashSha256}</strong>
              </span>
            </div>
          )}
        </div>

        {/* Barra de acciones adaptable (PC, Laptop, Tablet y Celular) */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setShowQr(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-brand-600 to-inst-teal-600 text-white hover:from-brand-700 hover:to-inst-teal-700 shadow-md shadow-brand-600/20 transition cursor-pointer"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>Link & Código QR</span>
            </button>

            <button
              onClick={() => setShowPdf(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>{isOpen ? 'Vista Previa PDF' : 'Ver PDF Firmado'}</span>
            </button>

            <a
              href={buildDocumentUrl(evento._id, 'excel')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 transition"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>Excel (.xlsx)</span>
            </a>

            <a
              href={buildDocumentUrl(evento._id, 'docx')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>Word (.docx)</span>
            </a>

            {evento.googleSheetUrl && (
              <a
                href={evento.googleSheetUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
              >
                <span>Google Sheet</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
          </div>

          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
            {isOpen ? (
              <button
                onClick={handleCloseEvento}
                disabled={closing}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#053826] text-white hover:bg-[#042b1d] transition cursor-pointer disabled:opacity-60"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>{closing ? 'Generando PDF Oficial...' : 'Cerrar y Publicar PDF Firmado'}</span>
              </button>
            ) : (
              user?.role === 'admin' && (
                <button
                  onClick={handleReopenEvento}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 text-white hover:bg-amber-600 transition cursor-pointer"
                >
                  <Unlock className="w-4 h-4 shrink-0" />
                  <span>Reabrir Lista</span>
                </button>
              )
            )}

            {user?.role === 'admin' && (
              <button
                onClick={() => {
                  setDeleteError('');
                  setConfirmDeleteEvento(true);
                }}
                title="Eliminar toda la capacitación / asistencia"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Eliminar</span>
              </button>
            )}
          </div>
        </div>

        {actionMsg && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
            {actionMsg}
          </div>
        )}

        {/* Estado y control de Certificados de Asistencia al cerrar evento */}
        {!isOpen && asistentes.length > 0 && (
          <div className="mt-4 p-4 rounded-2xl bg-[#f5f8f6] border border-brand-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <Award className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-slate-900">
                  Certificados PDF por Correo Electrónico (Participantes y Ponentes)
                </div>
                {evento.certStatus === 'ENVIANDO' && (
                  <div className="text-inst-teal-700 font-bold mt-0.5">
                    Generando y enviando certificados: {evento.certSentCount || 0} de{' '}
                    {evento.certTotalCount || asistentes.length}...
                  </div>
                )}
                {evento.certStatus === 'COMPLETADO' && (
                  <div className="text-brand-700 font-semibold mt-0.5">
                    {evento.certSentCount} certificado(s) enviado(s) exitosamente
                    {evento.certLastSentAt
                      ? ` · ${new Date(evento.certLastSentAt).toLocaleString('es-CO')}`
                      : ''}
                  </div>
                )}
                {(evento.certStatus === 'PARCIAL' || evento.certStatus === 'ERROR') && (
                  <div className="text-rose-700 font-semibold mt-0.5">
                    {evento.certSentCount || 0} enviado(s), {evento.certFailedCount || 0} con fallo.{' '}
                    {evento.certLastError}
                  </div>
                )}
                {(!evento.certStatus || evento.certStatus === 'NO_ENVIADO') && (
                  <div className="text-slate-600 mt-0.5">
                    Aún no se han enviado certificados para esta actividad.
                  </div>
                )}
              </div>
            </div>

            {evento.certStatus !== 'ENVIANDO' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(evento.certStatus === 'PARCIAL' || evento.certStatus === 'ERROR') && (
                  <button
                    type="button"
                    disabled={sendingCerts}
                    onClick={() => handleSendCertificates(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-inst-teal-600 text-white hover:bg-inst-teal-700 transition cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Reintentar pendientes
                  </button>
                )}
                <button
                  type="button"
                  disabled={sendingCerts}
                  onClick={() => handleSendCertificates(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-brand-300 text-brand-800 hover:bg-brand-50 transition cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {evento.certStatus === 'COMPLETADO'
                    ? 'Reenviar todos'
                    : 'Enviar Certificados Ahora'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabla en Vivo de Asistentes y Firmas */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Participantes Registrados ({asistentes.length})
            </h2>
            <p className="text-xs text-slate-500">
              Cada registro cuenta con firma manuscrita digital, consentimiento jurídico y hash SHA-256.
            </p>
          </div>
          <button
            onClick={() => fetchDetail(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualizar
          </button>
        </div>

        {asistentes.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-bold text-slate-700">
              Aún no han ingresado firmas en esta sesión.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Comparta el enlace o proyecte el Código QR para que los asistentes firmen desde su
              celular o computador.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Asistente / Identificación</th>
                  <th className="py-3 px-4">Dependencia</th>
                  <th className="py-3 px-4">Vinculación / Nivel</th>
                  <th className="py-3 px-4">Contacto</th>
                  <th className="py-3 px-4">Firma Electrónica</th>
                  <th className="py-3 px-4">Evidencia Auditoría</th>
                  {user?.role === 'admin' && <th className="py-3 px-4 text-right">Acción</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {asistentes.map((a) => (
                  <tr key={a._id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 font-mono font-bold text-slate-500">{a.orden}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{a.nombresApellidos}</div>
                      <div className="font-mono text-slate-500">CC/ID: {a.identificacion}</div>
                      <div className="text-[11px] text-slate-400">
                        Pob: {a.poblacion} · Edad: {a.rangoEdad} · Ley 1581:{' '}
                        {a.autorizoDatos ? 'SI' : 'NO'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-medium max-w-[190px]">
                      {a.dependenciaTexto}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                        {a.vinculacion}
                      </span>
                      {a.nivelJerarquico && a.nivelJerarquico !== 'NO_APLICA' && (
                        <div className="mt-1">
                          <span
                            className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                              a.nivelJerarquico === 'PONENTE'
                                ? 'bg-inst-teal-50 text-inst-teal-800 border-inst-teal-200'
                                : 'bg-brand-50/70 text-brand-800 border-brand-200/70'
                            }`}
                          >
                            {NIVEL_LABELS[a.nivelJerarquico] || a.nivelJerarquico}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{a.correo}</div>
                      <div className="text-slate-500">{a.telefono}</div>
                      {a.certSent && (
                        <span
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-brand-700 bg-brand-50 border border-brand-200 px-1.5 py-0.5 rounded"
                          title={
                            a.certSentAt
                              ? `Certificado enviado el ${new Date(a.certSentAt).toLocaleString('es-CO')}`
                              : 'Certificado enviado'
                          }
                        >
                          <Award className="w-3 h-3" />
                          Certificado enviado
                        </span>
                      )}
                      {!a.certSent && a.certError && (
                        <div
                          className="mt-1 text-[10px] font-semibold text-rose-600 truncate max-w-[180px]"
                          title={a.certError}
                        >
                          Error cert.: {a.certError}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="w-32 h-12 rounded-lg border border-slate-200 signature-grid-bg flex items-center justify-center p-1 overflow-hidden">
                        <img
                          src={a.firmaDataUrl}
                          alt={`Firma ${a.nombresApellidos}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700 font-medium">
                        {a.audit?.signedAt
                          ? new Date(a.audit.signedAt).toLocaleString('es-CO')
                          : ''}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span
                          className="font-mono text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded"
                          title={`SHA-256: ${a.evidenceHashSha256}`}
                        >
                          SHA256: {a.evidenceHashSha256?.slice(0, 10)}…
                        </span>
                        {a.otpVerificado && (
                          <span className="text-[10px] font-bold bg-inst-teal-50 text-inst-teal-700 border border-inst-teal-200 px-1.5 py-0.5 rounded">
                            OTP
                          </span>
                        )}
                      </div>
                    </td>
                    {user?.role === 'admin' && (
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => {
                            setDeleteError('');
                            setDeleteAsistenteTarget(a);
                          }}
                          title="Eliminar este registro de asistencia"
                          className="p-1.5 rounded-xl text-rose-600 bg-rose-50 border border-rose-200/70 hover:bg-rose-100 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showQr && (
        <QrShareModal
          evento={evento}
          publicBaseUrl={publicBaseUrl}
          onClose={() => setShowQr(false)}
        />
      )}

      {showPdf && <PdfPreviewModal evento={evento} onClose={() => setShowPdf(false)} />}

      {/* Confirmar eliminación del evento completo */}
      <ConfirmDeleteModal
        open={confirmDeleteEvento}
        title="Eliminar Capacitación / Asistencia"
        description={`¿Desea eliminar permanentemente "${evento.actividad}" junto con sus ${asistentes.length} firmas registradas y documentos PDF/Word asociados?`}
        confirmLabel="Eliminar actividad"
        loading={deleting}
        error={deleteError}
        onConfirm={async () => {
          setDeleting(true);
          setDeleteError('');
          try {
            await api.delete(`/eventos/${evento._id}`);
            navigate('/eventos');
          } catch (err) {
            setDeleteError(err.response?.data?.message || 'No se pudo eliminar la actividad.');
          } finally {
            setDeleting(false);
          }
        }}
        onCancel={() => {
          setConfirmDeleteEvento(false);
          setDeleteError('');
        }}
      />

      {/* Confirmar eliminación de un participante individual */}
      <ConfirmDeleteModal
        open={Boolean(deleteAsistenteTarget)}
        title="Eliminar Registro de Participante"
        description={
          deleteAsistenteTarget
            ? `¿Desea eliminar el registro y firma de "${deleteAsistenteTarget.nombresApellidos}" (ID: ${deleteAsistenteTarget.identificacion})?${
                evento.estado === 'CERRADO'
                  ? ' El PDF oficial firmado se regenerará automáticamente sin este registro.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Eliminar registro"
        loading={deleting}
        error={deleteError}
        onConfirm={async () => {
          if (!deleteAsistenteTarget) return;
          setDeleting(true);
          setDeleteError('');
          try {
            const res = await api.delete(
              `/eventos/${evento._id}/asistentes/${deleteAsistenteTarget._id}`
            );
            setDeleteAsistenteTarget(null);
            setActionMsg(res.data.message);
            await fetchDetail(true);
          } catch (err) {
            setDeleteError(err.response?.data?.message || 'No se pudo eliminar el participante.');
          } finally {
            setDeleting(false);
          }
        }}
        onCancel={() => {
          setDeleteAsistenteTarget(null);
          setDeleteError('');
        }}
      />
    </div>
  );
}
