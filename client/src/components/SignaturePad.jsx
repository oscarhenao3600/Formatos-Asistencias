import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2, Maximize2, Minimize2, PenTool } from 'lucide-react';

export default function SignaturePad({ onChange }) {
  const canvasRef = useRef(null);
  const strokesRef = useRef([]); // Array de trazos [{ points: [{x, y}] }]
  const currentStrokeRef = useRef(null);
  const isDrawingRef = useRef(false);

  const [hasSignature, setHasSignature] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const redrawAll = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;

    for (const stroke of strokesRef.current) {
      const pts = stroke.points;
      if (!pts || pts.length === 0) continue;
      ctx.beginPath();
      if (pts.length === 1) {
        ctx.arc(pts[0].x, pts[0].y, 1.3, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        continue;
      }
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
  };

  const emitImage = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokesRef.current.length === 0) {
      setHasSignature(false);
      onChange('');
      return;
    }
    setHasSignature(true);
    onChange(canvas.toDataURL('image/png'));
  };

  useEffect(() => {
    // Pequeño timeout para esperar layout tras abrir/cerrar modo ampliado
    const t = setTimeout(() => {
      redrawAll();
      emitImage();
    }, 50);

    const handleResize = () => {
      redrawAll();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', handleResize);
    };
  }, [expanded]);

  const getRelativePoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getRelativePoint(e);
    const newStroke = { points: [pt] };
    strokesRef.current.push(newStroke);
    currentStrokeRef.current = newStroke;
    redrawAll();
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    e.preventDefault();
    const pt = getRelativePoint(e);
    currentStrokeRef.current.points.push(pt);
    redrawAll();
  };

  const handlePointerUp = (e) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
    redrawAll();
    emitImage();
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current.pop();
    redrawAll();
    emitImage();
  };

  const handleClear = () => {
    strokesRef.current = [];
    redrawAll();
    emitImage();
  };

  return (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs p-4 flex flex-col justify-center'
          : 'w-full'
      }
    >
      <div
        className={`bg-white rounded-2xl border-2 ${
          hasSignature ? 'border-brand-600' : 'border-slate-300 border-dashed'
        } overflow-hidden shadow-xs ${expanded ? 'max-w-3xl w-full mx-auto' : ''}`}
      >
        {/* Barra de controles del pad */}
        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <PenTool className="w-3.5 h-3.5 text-brand-600 shrink-0" />
            <span>Dibuje su firma aquí</span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!hasSignature}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-slate-200/70 disabled:opacity-40 transition cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Deshacer
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={!hasSignature}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40 transition cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Limpiar
            </button>
            <button
              type="button"
              onClick={() => setExpanded(!expanded)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 transition cursor-pointer"
            >
              {expanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  Listo
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  Ampliar
                </>
              )}
            </button>
          </div>
        </div>

        {/* Lienzo táctil */}
        <div className="relative signature-grid-bg select-none">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className={`w-full block cursor-crosshair ${expanded ? 'h-72 sm:h-80' : 'h-44 sm:h-48'}`}
          />

          {/* Línea guía de firma */}
          <div className="pointer-events-none absolute inset-x-8 bottom-7 border-b border-slate-300/90 flex justify-center">
            {!hasSignature && (
              <span className="text-[11px] font-semibold text-slate-400 pb-1">
                Firme sobre la línea
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
