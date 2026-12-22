import React, { useEffect, useState } from 'react';
import {
  Folder,
  FolderOpen,
  FileText,
  Download,
  Eye,
  Search,
  Calendar,
  Users,
  ShieldCheck,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import api, { buildDocumentUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import PdfPreviewModal from '../components/PdfPreviewModal';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';

export default function RepositorioPdfsPage() {
  const { user } = useAuth();
  const [grupos, setGrupos] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [selectedDep, setSelectedDep] = useState('');
  const [tipoFormato, setTipoFormato] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [previewEvento, setPreviewEvento] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const loadRepositorio = async () => {
    setLoading(true);
    try {
      const res = await api.get('/eventos/repositorio-pdfs', {
        params: {
          tipoFormato: tipoFormato || undefined,
          search: search || undefined,
        },
      });
      setGrupos(res.data.gruposDependencia || []);
      setEventos(res.data.eventos || []);
    } catch (err) {
      console.error('Error cargando repositorio de PDFs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRepositorio();
  }, [tipoFormato]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadRepositorio();
  };

  const filteredEventos = selectedDep
    ? eventos.filter((ev) => (ev.dependencia?._id || 'sin-dependencia') === selectedDep)
    : eventos;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          Repositorio Oficial de PDFs Firmados por Dependencia
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Consulta y auditoría de formatos oficiales cerrados y firmados electrónicamente, organizados
          por dependencia convocante.
        </p>
      </div>

      {/* Carpetas por Dependencia */}
      {grupos.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            onClick={() => setSelectedDep('')}
            className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
              selectedDep === ''
                ? 'inst-dark-gradient text-white border-[#053826] shadow-md'
                : 'bg-white text-slate-800 border-slate-200 hover:border-brand-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <FolderOpen
                className={`w-6 h-6 ${selectedDep === '' ? 'text-brand-300' : 'text-brand-600'}`}
              />
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                  selectedDep === '' ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {eventos.length} PDFs
              </span>
            </div>
            <div className="font-extrabold text-sm mt-3">Todas las Dependencias</div>
            <div
              className={`text-xs mt-0.5 ${
                selectedDep === '' ? 'text-emerald-100/75' : 'text-slate-500'
              }`}
            >
              Vista consolidada institucional
            </div>
          </button>

          {grupos.map((g) => {
            const active = selectedDep === g.id;
            return (
              <button
                key={g.id}
                onClick={() => setSelectedDep(active ? '' : g.id)}
                className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-br from-brand-600 to-inst-teal-600 text-white border-brand-600 shadow-md shadow-brand-600/20'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-brand-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  {active ? (
                    <FolderOpen className="w-6 h-6 text-white" />
                  ) : (
                    <Folder className="w-6 h-6 text-inst-teal-600" />
                  )}
                  <span
                    className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {g.totalDocumentos} PDF{g.totalDocumentos === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="font-extrabold text-sm mt-3 line-clamp-2" title={g.nombre}>
                  {g.nombre}
                </div>
                <div className={`text-xs mt-1 ${active ? 'text-emerald-50' : 'text-slate-500'}`}>
                  {g.totalFirmas} firmas verificadas
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Buscador y filtro */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar documento firmado por actividad, capacitación o lugar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
          />
        </form>
        <select
          value={tipoFormato}
          onChange={(e) => setTipoFormato(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
        >
          <option value="">Todos los tipos de formato</option>
          <option value="CAPACITACION">Capacitaciones (R-DF-PTH-149)</option>
          <option value="USO_GENERAL">Uso General (R-DF-SGI-028)</option>
        </select>
      </div>

      {/* Tabla de PDFs firmados */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Consultando documentos oficiales firmados...
        </div>
      ) : filteredEventos.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="text-base font-bold text-slate-800">
            No hay PDFs firmados publicados en esta selección
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Los documentos aparecen aquí automáticamente en cuanto el funcionario responsable cierra y
            firma oficialmente la lista de asistencia.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Documento / Actividad</th>
                  <th className="py-3.5 px-4">Dependencia</th>
                  <th className="py-3.5 px-4">Formato</th>
                  <th className="py-3.5 px-4">Fecha Evento</th>
                  <th className="py-3.5 px-4">Firmas</th>
                  <th className="py-3.5 px-5 text-right">Acciones PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredEventos.map((ev) => (
                  <tr key={ev._id} className="hover:bg-slate-50/80 transition">
                    <td className="py-4 px-5">
                      <div className="font-extrabold text-sm text-slate-900">{ev.actividad}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                        <span>Lugar: {ev.lugar}</span>
                        {ev.pdfHashSha256 && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            <ShieldCheck className="w-3 h-3" />
                            SHA-256: {ev.pdfHashSha256.slice(0, 12)}…
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-4 font-semibold text-slate-700">
                      {ev.dependencia?.nombre || ev.convoca}
                    </td>
                    <td className="py-4 px-4">
                      <span className="font-mono font-bold text-[11px] px-2 py-1 rounded-md bg-slate-100 text-slate-800">
                        {ev.tipoFormato === 'CAPACITACION' ? 'R-DF-PTH-149' : 'R-DF-SGI-028'}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {ev.fecha}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center gap-1 font-bold bg-brand-50 text-brand-800 border border-brand-200/70 px-2.5 py-1 rounded-lg">
                        <Users className="w-3.5 h-3.5" />
                        {ev.totalAsistentes || 0}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => setPreviewEvento(ev)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold bg-[#053826] text-white hover:bg-[#042b1d] transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Visualizar
                        </button>
                        <a
                          href={buildDocumentUrl(ev._id, 'pdf', { inline: false })}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Descargar
                        </a>
                        {ev.googlePdfUrl && (
                          <a
                            href={ev.googlePdfUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition"
                            title="Ver copia en Google Drive"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {user?.role === 'admin' && (
                          <button
                            onClick={() => {
                              setDeleteError('');
                              setDeleteTarget(ev);
                            }}
                            title="Eliminar documento y capacitación"
                            className="p-2 rounded-xl text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition cursor-pointer"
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
        </div>
      )}

      {previewEvento && (
        <PdfPreviewModal evento={previewEvento} onClose={() => setPreviewEvento(null)} />
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Eliminar Documento Firmado y Actividad"
        description={
          deleteTarget
            ? `¿Desea eliminar permanentemente "${deleteTarget.actividad}" y su PDF firmado del repositorio oficial?`
            : ''
        }
        confirmLabel="Eliminar permanentemente"
        loading={deleting}
        error={deleteError}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          setDeleteError('');
          try {
            await api.delete(`/eventos/${deleteTarget._id}`);
            setDeleteTarget(null);
            await loadRepositorio();
          } catch (err) {
            setDeleteError(err.response?.data?.message || 'No se pudo eliminar el documento.');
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
