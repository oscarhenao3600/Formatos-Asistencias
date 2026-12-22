import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  QrCode,
  Search,
  Calendar,
  Clock,
  MapPin,
  Users,
  FileSpreadsheet,
  FileText,
  ExternalLink,
  CheckCircle2,
  Radio,
  X,
  Building2,
  Trash2,
} from 'lucide-react';
import api, { buildDocumentUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import QrShareModal from '../components/QrShareModal';
import PdfPreviewModal from '../components/PdfPreviewModal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

export default function EventosPage() {
  const { user } = useAuth();
  const [eventos, setEventos] = useState([]);
  const [dependencias, setDependencias] = useState([]);
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [formatoFilter, setFormatoFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [qrEvento, setQrEvento] = useState(null);
  const [pdfEvento, setPdfEvento] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    tipoFormato: 'CAPACITACION',
    actividad: '',
    dependenciaId: user?.dependencia?.id || '',
    convoca: user?.dependencia?.nombre || '',
    fecha: todayStr,
    hora: '08:00 AM',
    lugar: 'Virtual - Google Meet / Teams',
    descripcion: '',
    cupoMaximo: 0,
    requireOtpOverride: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [evRes, depRes] = await Promise.all([
        api.get('/eventos', {
          params: {
            search: search || undefined,
            estado: estadoFilter || undefined,
            tipoFormato: formatoFilter || undefined,
          },
        }),
        api.get('/eventos/dependencias'),
      ]);
      setEventos(evRes.data.eventos || []);
      setPublicBaseUrl(evRes.data.publicBaseUrl || '');
      const deps = depRes.data.dependencias || [];
      setDependencias(deps);
      if (!form.dependenciaId && deps.length > 0) {
        const defDep =
          deps.find((d) => d._id === user?.dependencia?.id) || deps[0];
        setForm((prev) => ({
          ...prev,
          dependenciaId: defDep._id,
          convoca: prev.convoca || defDep.nombre,
        }));
      }
    } catch (err) {
      console.error('Error cargando eventos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [estadoFilter, formatoFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadData();
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormErr('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        cupoMaximo: Number(form.cupoMaximo) || 0,
        requireOtpOverride:
          form.requireOtpOverride === ''
            ? null
            : form.requireOtpOverride === 'true',
      };
      const res = await api.post('/eventos', payload);
      setCreateOpen(false);
      setForm((prev) => ({
        ...prev,
        actividad: '',
        descripcion: '',
      }));
      await loadData();
      setQrEvento(res.data.evento);
    } catch (err) {
      setFormErr(err.response?.data?.message || 'Error creando la capacitación/asistencia.');
    } finally {
      setSaving(false);
    }
  };

  const abiertosCount = eventos.filter((e) => e.estado === 'ABIERTO').length;
  const cerradosCount = eventos.filter((e) => e.estado === 'CERRADO').length;
  const totalFirmas = eventos.reduce((acc, e) => acc + (e.totalAsistentes || 0), 0);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {user?.role === 'admin'
              ? 'Gestión de Capacitaciones y Asistencias'
              : 'Mis Capacitaciones y Listados de Asistencia'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {user?.role === 'admin'
              ? 'Vista global de todas las actividades, enlaces QR simultáneos y documentos firmados.'
              : 'Cree sus actividades, comparta el QR en vivo y descargue sus formatos firmados y Excel.'}
          </p>
        </div>

        <button
          onClick={() => {
            setFormErr('');
            setCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-brand-600 to-inst-teal-600 hover:from-brand-700 hover:to-inst-teal-700 text-white text-sm font-bold shadow-lg shadow-brand-600/25 transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nueva Capacitación / Asistencia
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Sesiones Activas (En Vivo)
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">{abiertosCount}</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
            <Radio className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Documentos Cerrados / Firmados
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">{cerradosCount}</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-inst-teal-50 text-inst-teal-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Firmas Electrónicas Recolectadas
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">{totalFirmas}</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-brand-50/80 text-brand-700 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nombre de capacitación, actividad o área que convoca..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
          />
        </form>

        <select
          value={formatoFilter}
          onChange={(e) => setFormatoFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
        >
          <option value="">Todos los formatos</option>
          <option value="CAPACITACION">Capacitaciones (R-DF-PTH-149)</option>
          <option value="USO_GENERAL">Uso General (R-DF-SGI-028)</option>
        </select>

        <select
          value={estadoFilter}
          onChange={(e) => setEstadoFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
        >
          <option value="">Todos los estados</option>
          <option value="ABIERTO">Abiertos (Recibiendo firmas)</option>
          <option value="CERRADO">Cerrados (PDF Firmado)</option>
        </select>
      </div>

      {/* Listado de tarjetas */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Cargando capacitaciones y formatos de asistencia...
        </div>
      ) : eventos.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto mb-3">
            <Plus className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            Aún no hay capacitaciones o listados registrados
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Cree su primera capacitación o control de asistencia general para obtener de inmediato su
            enlace público, código QR y hoja sincronizada.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {eventos.map((ev) => {
            const isOpen = ev.estado === 'ABIERTO';
            const isCap = ev.tipoFormato === 'CAPACITACION';
            return (
              <div
                key={ev._id}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-brand-300 shadow-xs hover:shadow-md transition p-5 flex flex-col justify-between gap-4 min-w-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${
                        isCap
                          ? 'bg-brand-50 text-brand-800 border border-brand-200/80'
                          : 'bg-inst-teal-50 text-inst-teal-800 border border-inst-teal-200/80'
                      }`}
                    >
                      {isCap ? 'Capacitación · R-DF-PTH-149' : 'Uso General · R-DF-SGI-028'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                        isOpen
                          ? 'bg-brand-50 text-brand-700 border border-brand-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isOpen ? 'bg-brand-500 animate-pulse' : 'bg-slate-500'
                        }`}
                      />
                      {isOpen ? 'Abierto (En vivo)' : 'Cerrado / Firmado'}
                    </span>
                  </div>

                  <Link
                    to={`/eventos/${ev._id}`}
                    className="text-lg font-extrabold text-slate-900 hover:text-brand-700 transition line-clamp-2"
                  >
                    {ev.actividad}
                  </Link>

                  <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                      <span className="truncate font-medium">
                        {ev.dependencia?.nombre || ev.convoca}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {ev.fecha}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {ev.hora}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {ev.lugar}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Barra inferior de acciones rápidas */}
                <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800 bg-slate-100 px-3 py-1.5 rounded-xl">
                    <Users className="w-3.5 h-3.5 text-brand-600" />
                    {ev.totalAsistentes || 0} firmas
                    {ev.cupoMaximo > 0 ? ` / ${ev.cupoMaximo}` : ''}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isOpen && (
                      <button
                        onClick={() => setQrEvento(ev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-inst-teal-50 text-inst-teal-700 border border-inst-teal-200/70 hover:bg-inst-teal-100 transition cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Link & QR
                      </button>
                    )}

                    <button
                      onClick={() => setPdfEvento(ev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                      title="Previsualizar o descargar PDF oficial firmado"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      PDF
                    </button>

                    <a
                      href={buildDocumentUrl(ev._id, 'excel')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-brand-50 text-brand-700 hover:bg-brand-100 transition"
                      title="Descargar listado Excel con firmas y auditoría"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Excel
                    </a>

                    {ev.googleSheetUrl && (
                      <a
                        href={ev.googleSheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 hover:bg-amber-100 transition"
                        title="Abrir Hoja de Cálculo en Google Drive"
                      >
                        Sheets
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <Link
                      to={`/eventos/${ev._id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#053826] text-white hover:bg-[#042b1d] transition"
                    >
                      Gestionar
                    </Link>

                    {user?.role === 'admin' && (
                      <button
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(ev);
                        }}
                        title="Eliminar capacitación / asistencia"
                        className="p-1.5 rounded-xl text-rose-600 bg-rose-50 border border-rose-200/70 hover:bg-rose-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Crear Capacitación / Asistencia */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  Crear Nueva Capacitación o Listado de Asistencia
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Generará automáticamente enlace público, código QR y hoja en Google Drive (si está activa).
                </p>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              {/* Selección visual de plantilla oficial */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                  Plantilla Oficial a Diligenciar
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, tipoFormato: 'CAPACITACION' })}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer ${
                      form.tipoFormato === 'CAPACITACION'
                        ? 'border-brand-600 bg-brand-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-mono font-bold text-brand-700">R-DF-PTH-149 · v002</div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                      Asistencia - Capacitaciones
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Incluye Nivel Jerárquico (Talento Humano)
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setForm({ ...form, tipoFormato: 'USO_GENERAL' })}
                    className={`text-left p-3.5 rounded-2xl border-2 transition cursor-pointer ${
                      form.tipoFormato === 'USO_GENERAL'
                        ? 'border-inst-teal-600 bg-inst-teal-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-mono font-bold text-inst-teal-700">R-DF-SGI-028 · v003</div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                      Control Asistencia Uso General
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Reuniones, mesas técnicas, comités y ciudadanía
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre de la Actividad / Capacitación *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Inducción SG-SST y Seguridad de la Información 2026"
                  value={form.actividad}
                  onChange={(e) => setForm({ ...form, actividad: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dependencia (Clasificación PDF) *
                  </label>
                  <select
                    required
                    value={form.dependenciaId}
                    onChange={(e) => {
                      const dep = dependencias.find((d) => d._id === e.target.value);
                      setForm({
                        ...form,
                        dependenciaId: e.target.value,
                        convoca: dep ? dep.nombre : form.convoca,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
                  >
                    <option value="">Seleccione dependencia...</option>
                    {dependencias.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Convoca (Texto en encabezado) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.convoca}
                    onChange={(e) => setForm({ ...form, convoca: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={form.fecha}
                    onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hora *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. 09:00 AM"
                    value={form.hora}
                    onChange={(e) => setForm({ ...form, hora: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cupo Máx. (0 = libre)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.cupoMaximo}
                    onChange={(e) => setForm({ ...form, cupoMaximo: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lugar / Plataforma *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Virtual Meet / Sala CAM Piso 3"
                    value={form.lugar}
                    onChange={(e) => setForm({ ...form, lugar: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Verificación OTP por Correo
                  </label>
                  <select
                    value={form.requireOtpOverride}
                    onChange={(e) => setForm({ ...form, requireOtpOverride: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
                  >
                    <option value="">Usar política global del Admin</option>
                    <option value="true">Exigir código OTP por correo en esta sesión</option>
                    <option value="false">No exigir OTP (solo firma + consentimiento)</option>
                  </select>
                </div>
              </div>

              {formErr && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {formErr}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-brand-600 to-inst-teal-600 text-white hover:from-brand-700 hover:to-inst-teal-700 shadow-md shadow-brand-600/20 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Creando...' : 'Crear y Generar QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrEvento && (
        <QrShareModal
          evento={qrEvento}
          publicBaseUrl={publicBaseUrl}
          onClose={() => setQrEvento(null)}
        />
      )}

      {pdfEvento && <PdfPreviewModal evento={pdfEvento} onClose={() => setPdfEvento(null)} />}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Eliminar Capacitación / Asistencia"
        description={
          deleteTarget
            ? `¿Desea eliminar permanentemente "${deleteTarget.actividad}" junto con sus ${
                deleteTarget.totalAsistentes || 0
              } firmas registradas y archivos generados?`
            : ''
        }
        confirmLabel="Eliminar actividad"
        loading={deleting}
        error={deleteError}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          setDeleteError('');
          try {
            await api.delete(`/eventos/${deleteTarget._id}`);
            setDeleteTarget(null);
            await loadData();
          } catch (err) {
            setDeleteError(err.response?.data?.message || 'No se pudo eliminar la actividad.');
          } finally {
            setDeleting(false);
          }
        }}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError('');
        }}
      />
    </div>
  );
}
