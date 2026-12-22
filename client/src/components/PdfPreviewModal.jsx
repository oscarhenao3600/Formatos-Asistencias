import React from 'react';
import { Download, ExternalLink, ShieldCheck, X, FileText } from 'lucide-react';
import { buildDocumentUrl } from '../services/api';

export default function PdfPreviewModal({ evento, onClose }) {
  if (!evento) return null;

  const inlineUrl = buildDocumentUrl(evento._id, 'pdf', { inline: true });
  const downloadUrl = buildDocumentUrl(evento._id, 'pdf', { inline: false });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {evento.actividad}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{evento.dependencia?.nombre || evento.convoca}</span>
                <span>·</span>
                <span>{evento.fecha}</span>
                {evento.pdfHashSha256 && (
                  <span
                    className="inline-flex items-center gap-1 font-mono text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-md"
                    title={`SHA-256 PDF: ${evento.pdfHashSha256}`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    SHA-256: {evento.pdfHashSha256.slice(0, 14)}...
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={inlineUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Nueva pestaña
            </a>
            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white hover:bg-brand-700 transition shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar PDF
            </a>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Visor PDF embebido */}
        <div className="flex-1 bg-slate-800">
          <iframe
            title={`PDF ${evento.actividad}`}
            src={inlineUrl}
            className="w-full h-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
