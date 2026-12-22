import React, { useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Check, Download, Maximize2, Minimize2, ExternalLink, X, QrCode } from 'lucide-react';
import { buildPublicAttendanceUrl } from '../services/api';

export default function QrShareModal({ evento, publicBaseUrl, onClose }) {
  const [copied, setCopied] = useState(false);
  const [projectorMode, setProjectorMode] = useState(false);

  if (!evento) return null;

  const publicUrl = buildPublicAttendanceUrl(evento.slug, publicBaseUrl);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback
    }
  };

  const handleDownloadQr = () => {
    const canvas = document.getElementById('qr-evento-canvas');
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `QR_${evento.slug}.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className={`bg-white rounded-3xl shadow-2xl border border-slate-200 transition-all max-h-[92vh] overflow-y-auto ${
          projectorMode ? 'max-w-3xl w-full p-6 sm:p-10' : 'max-w-md w-full p-5 sm:p-6'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo-alcaldia-armenia.png"
              alt="Alcaldía de Armenia"
              className="w-11 h-11 rounded-full object-cover ring-2 ring-brand-100 shadow-sm shrink-0"
            />
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 leading-tight">
                Enlace y Código QR de Asistencia
              </h3>
              <p className="text-xs text-slate-500">
                Alcaldía de Armenia · #ConMásOportunidades
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setProjectorMode(!projectorMode)}
              title={projectorMode ? 'Vista compacta' : 'Modo Proyección en Sala / Videollamada'}
              className="p-2 rounded-xl text-slate-500 hover:text-brand-700 hover:bg-brand-50 transition cursor-pointer"
            >
              {projectorMode ? (
                <Minimize2 className="w-5 h-5" />
              ) : (
                <Maximize2 className="w-5 h-5" />
              )}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="bg-[#f5f8f6] rounded-2xl border border-brand-200/70 p-5 text-center">
          <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-brand-100 text-brand-800 mb-2">
            {evento.tipoFormato === 'CAPACITACION'
              ? 'Capacitación · R-DF-PTH-149'
              : 'Uso General · R-DF-SGI-028'}
          </span>
          <h4
            className={`font-extrabold text-slate-900 ${
              projectorMode ? 'text-2xl mt-1' : 'text-base'
            }`}
          >
            {evento.actividad}
          </h4>
          <p className="text-xs text-slate-500 mt-1">
            {evento.convoca} · {evento.fecha} · {evento.hora}
          </p>

          <div className="my-5 inline-flex max-w-full p-4 sm:p-5 bg-white rounded-2xl shadow-md border border-slate-200 [&_canvas]:max-w-full [&_canvas]:!h-auto">
            <QRCodeCanvas
              id="qr-evento-canvas"
              value={publicUrl}
              size={projectorMode ? 320 : 210}
              level="H"
              includeMargin={false}
              fgColor="#042b1d"
              bgColor="#ffffff"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white border border-slate-300 rounded-xl p-1.5 sm:pl-3 min-w-0">
            <input
              type="text"
              readOnly
              value={publicUrl}
              className="flex-1 min-w-0 px-2 sm:px-0 py-1 text-xs font-mono text-slate-700 bg-transparent focus:outline-none truncate"
            />
            <button
              onClick={handleCopy}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition shrink-0 cursor-pointer ${
                copied
                  ? 'bg-brand-600 text-white'
                  : 'bg-[#053826] text-white hover:bg-[#042b1d]'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={handleDownloadQr}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-brand-50 text-brand-700 border border-brand-200/70 hover:bg-brand-100 transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Descargar QR (.PNG)
          </button>
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
          >
            Abrir formulario público
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
