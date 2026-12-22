import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  FileCheck2,
  Calendar,
  Clock,
  MapPin,
  Building2,
  ShieldCheck,
  Mail,
  CheckCircle2,
  Send,
  AlertCircle,
  Lock,
} from 'lucide-react';
import api from '../services/api';
import SignaturePad from '../components/SignaturePad';

export default function PublicAsistenciaPage() {
  const { slug } = useParams();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [evento, setEvento] = useState(null);
  const [config, setConfig] = useState(null);
  const [catalogos, setCatalogos] = useState(null);

  // Formulario del participante
  const [form, setForm] = useState({
    nombresApellidos: '',
    identificacion: '',
    dependenciaSelect: '',
    dependenciaOtra: '',
    poblacion: '8', // 8. Otros por defecto pero editable
    rangoEdad: 'e', // e. 29-59 años por defecto pero editable
    vinculacion: 'CONTRATO',
    nivelJerarquico: 'NO_APLICA',
    telefono: '',
    correo: '',
    autorizoDatos: true,
    consentimientoFirma: false,
    firmaDataUrl: '',
  });

  // Flujo OTP por correo
  const [otpStep, setOtpStep] = useState('idle'); // idle | sent | verified
  const [otpCode, setOtpCode] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpMsg, setOtpMsg] = useState({ type: '', text: '' });

  // Envío final
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState('');
  const [comprobante, setComprobante] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/public/eventos/${slug}`)
      .then((res) => {
        setEvento(res.data.evento);
        setConfig(res.data.config);
        setCatalogos(res.data.catalogos);

        const deps = res.data.catalogos?.dependencias || [];
        const defaultDep =
          deps.find((d) => d.nombre === res.data.evento?.dependenciaNombre)?.nombre ||
          deps[0]?.nombre ||
          'OTRA';

        setForm((prev) => ({
          ...prev,
          dependenciaSelect: defaultDep,
        }));
      })
      .catch((err) => {
        setLoadError(
          err.response?.data?.message || 'No se pudo cargar el formulario de asistencia.'
        );
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handleEmailChange = (val) => {
    setForm({ ...form, correo: val });
    if (otpStep === 'verified' && val.trim().toLowerCase() !== verifiedEmail) {
      setOtpStep('idle');
      setOtpToken('');
      setOtpCode('');
    }
  };

  const handleSendOtp = async () => {
    if (!form.correo) {
      setOtpMsg({ type: 'err', text: 'Escriba primero su correo electrónico.' });
      return;
    }
    setOtpLoading(true);
    setOtpMsg({ type: '', text: '' });
    try {
      const res = await api.post(`/public/eventos/${slug}/send-otp`, {
        correo: form.correo,
      });
      setOtpStep('sent');
      setOtpMsg({ type: 'ok', text: res.data.message });
    } catch (err) {
      setOtpMsg({
        type: 'err',
        text: err.response?.data?.message || 'No se pudo enviar el código OTP.',
      });
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode || otpCode.trim().length < 6) {
      setOtpMsg({ type: 'err', text: 'Ingrese el código de 6 dígitos recibido en su correo.' });
      return;
    }
    setOtpLoading(true);
    setOtpMsg({ type: '', text: '' });
    try {
      const res = await api.post(`/public/eventos/${slug}/verify-otp`, {
        correo: form.correo,
        code: otpCode,
      });
      setOtpToken(res.data.verificationToken);
      setVerifiedEmail(form.correo.trim().toLowerCase());
      setOtpStep('verified');
      setOtpMsg({ type: 'ok', text: 'Correo verificado correctamente.' });
    } catch (err) {
      setOtpMsg({
        type: 'err',
        text: err.response?.data?.message || 'Código inválido o expirado.',
      });
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitErr('');

    const dependenciaTexto =
      form.dependenciaSelect === 'OTRA' ? form.dependenciaOtra.trim() : form.dependenciaSelect;

    if (!dependenciaTexto) {
      setSubmitErr('Por favor indique la dependencia o entidad a la que pertenece.');
      return;
    }

    if (config?.requireOtp && otpStep !== 'verified') {
      setSubmitErr('Primero debe verificar su correo electrónico con el código OTP de 6 dígitos.');
      return;
    }

    if (!form.consentimientoFirma) {
      setSubmitErr('Debe marcar la casilla de consentimiento jurídico de firma electrónica.');
      return;
    }

    if (!form.firmaDataUrl) {
      setSubmitErr('Por favor dibuje su firma manuscrita en el recuadro.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/public/eventos/${slug}/registrar`, {
        nombresApellidos: form.nombresApellidos,
        identificacion: form.identificacion,
        dependenciaTexto,
        poblacion: Number(form.poblacion),
        rangoEdad: form.rangoEdad,
        vinculacion: form.vinculacion,
        nivelJerarquico:
          evento.tipoFormato === 'CAPACITACION' ? form.nivelJerarquico : 'NO_APLICA',
        telefono: form.telefono,
        correo: form.correo,
        autorizoDatos: Boolean(form.autorizoDatos),
        consentimientoFirma: Boolean(form.consentimientoFirma),
        firmaDataUrl: form.firmaDataUrl,
        otpVerificationToken: otpToken,
      });
      setComprobante(res.data.comprobante);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitErr(
        err.response?.data?.message || 'Ocurrió un error al registrar su asistencia.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#eef4f0] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-lg border border-slate-200 p-8 text-center max-w-sm w-full">
          <img
            src="/logo-alcaldia-armenia.png"
            alt="Alcaldía de Armenia"
            className="w-16 h-16 rounded-full object-cover mx-auto mb-3 ring-2 ring-brand-200 animate-pulse"
          />
          <p className="text-sm font-bold text-slate-800">
            Cargando formato oficial de asistencia...
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !evento) {
    return (
      <div className="min-h-screen bg-[#eef4f0] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-lg border border-slate-200 p-8 text-center max-w-md w-full">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-extrabold text-slate-900">Enlace no disponible</h2>
          <p className="text-sm text-slate-500 mt-1">{loadError}</p>
        </div>
      </div>
    );
  }

  // Pantalla de Éxito / Comprobante Criptográfico
  if (comprobante) {
    return (
      <div className="min-h-screen inst-dark-gradient py-10 px-4 flex items-center justify-center">
        <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden">
          <div className="bg-gradient-to-r from-brand-600 to-inst-teal-600 p-6 sm:p-8 text-white text-center">
            <div className="flex items-center justify-center gap-3 mb-3">
              <img
                src="/logo-alcaldia-armenia.png"
                alt="Alcaldía de Armenia"
                className="w-14 h-14 rounded-full object-cover ring-2 ring-white/30 shadow-md"
              />
              <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-white" />
              </div>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold">
              ¡Asistencia Firmada con Éxito!
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100 mt-1">
              Su registro y firma electrónica quedaron incorporados en el formato oficial.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-4">
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Registro N°:</span>
                <span className="font-mono font-extrabold text-slate-900">
                  #{comprobante.orden}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Participante:</span>
                <span className="font-bold text-slate-900 text-right">
                  {comprobante.nombresApellidos}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Identificación:</span>
                <span className="font-mono font-bold text-slate-800">
                  {comprobante.identificacion}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Actividad:</span>
                <span className="font-bold text-slate-900 text-right">{comprobante.actividad}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Fecha y hora exacta:</span>
                <span className="font-mono text-slate-700">
                  {new Date(comprobante.signedAt).toLocaleString('es-CO')}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-brand-50/80 border border-brand-200 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-brand-900 mb-1">
                <ShieldCheck className="w-4 h-4 text-brand-600" />
                Sello de Integridad Criptográfica SHA-256
              </div>
              <div className="font-mono text-[11px] text-brand-800 break-all">
                {comprobante.evidenceHashSha256}
              </div>
            </div>

            <p className="text-[11px] text-center text-slate-400">
              Puede tomar captura de pantalla de este comprobante o cerrar esta ventana.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isClosed =
    evento.estado !== 'ABIERTO' ||
    (evento.cupoMaximo > 0 && evento.totalAsistentes >= evento.cupoMaximo);
  const isCap = evento.tipoFormato === 'CAPACITACION';

  return (
    <div className="min-h-screen bg-[#eef4f0] py-6 sm:py-10 px-3 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Encabezado Institucional del Evento */}
        <div className="inst-dark-gradient text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
          <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-brand-500/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-3 pb-4 mb-4 border-b border-white/12">
            <div className="flex items-center gap-3">
              <img
                src="/logo-alcaldia-armenia.png"
                alt="Alcaldía de Armenia"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover ring-2 ring-white/25 shadow-lg shrink-0"
              />
              <div>
                <div className="text-sm sm:text-base font-extrabold leading-tight">
                  Alcaldía de <span className="text-brand-300">Armenia</span>
                </div>
                <div className="text-[11px] text-emerald-100/80 font-semibold">
                  #ConMásOportunidades · {evento.formatMeta?.proceso}
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-white/12 text-brand-200 border border-white/15 shrink-0">
              <FileCheck2 className="w-3.5 h-3.5" />
              {evento.formatMeta?.codigo} · v{evento.formatMeta?.version}
            </span>
          </div>

          <h1 className="relative z-10 text-xl sm:text-2xl font-extrabold leading-snug">
            {evento.actividad}
          </h1>

          <div className="relative z-10 mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-emerald-50/90">
            <div className="flex items-center gap-2 sm:col-span-2">
              <Building2 className="w-4 h-4 text-brand-300 shrink-0" />
              <span>
                <strong>Convoca:</strong> {evento.convoca}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-300 shrink-0" />
              <span>
                <strong>Fecha:</strong> {evento.fecha}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-300 shrink-0" />
              <span>
                <strong>Hora:</strong> {evento.hora}
              </span>
            </div>
            <div className="flex items-center gap-2 sm:col-span-2">
              <MapPin className="w-4 h-4 text-brand-300 shrink-0" />
              <span>
                <strong>Lugar:</strong> {evento.lugar}
              </span>
            </div>
          </div>
        </div>

        {/* Si el formulario ya fue cerrado */}
        {isClosed ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs">
            <Lock className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h2 className="text-lg font-extrabold text-slate-900">
              Registro de Asistencia Cerrado
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Esta actividad ya finalizó su recepción de firmas o completó el cupo máximo permitido.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-8 space-y-6"
          >
            {/* Sección 1: Datos Personales */}
            <div className="space-y-4">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-brand-700 border-b border-slate-100 pb-2">
                1. Datos del Participante
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombres y Apellidos Completos *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Tal como aparece en su documento de identidad"
                    value={form.nombresApellidos}
                    onChange={(e) => setForm({ ...form, nombresApellidos: e.target.value })}
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Número de Identificación *
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    placeholder="Sin puntos ni espacios"
                    value={form.identificacion}
                    onChange={(e) => setForm({ ...form, identificacion: e.target.value })}
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Teléfono / Celular *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej. 3001234567"
                    value={form.telefono}
                    onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>
              </div>

              {/* Dependencia */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Dependencia / Área o Entidad *
                </label>
                <select
                  value={form.dependenciaSelect}
                  onChange={(e) => setForm({ ...form, dependenciaSelect: e.target.value })}
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
                >
                  {(catalogos?.dependencias || []).map((d) => (
                    <option key={d._id} value={d.nombre}>
                      {d.nombre}
                    </option>
                  ))}
                  <option value="OTRA">Otra dependencia / Entidad externa / Ciudadanía...</option>
                </select>

                {form.dependenciaSelect === 'OTRA' && (
                  <input
                    type="text"
                    required
                    placeholder="Escriba el nombre de su dependencia, empresa o entidad"
                    value={form.dependenciaOtra}
                    onChange={(e) => setForm({ ...form, dependenciaOtra: e.target.value })}
                    className="mt-2.5 w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                )}
              </div>

              {/* Población y Rango de Edad */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Grupo Poblacional *
                  </label>
                  <select
                    required
                    value={form.poblacion}
                    onChange={(e) => setForm({ ...form, poblacion: e.target.value })}
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
                  >
                    {(catalogos?.poblaciones || []).map((p) => (
                      <option key={p.codigo} value={p.codigo}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rango de Edad *
                  </label>
                  <select
                    required
                    value={form.rangoEdad}
                    onChange={(e) => setForm({ ...form, rangoEdad: e.target.value })}
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
                  >
                    {(catalogos?.rangosEdad || []).map((r) => (
                      <option key={r.codigo} value={r.codigo}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Vinculación y Nivel Jerárquico */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tipo de Vinculación *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(catalogos?.vinculaciones || []).map((v) => {
                      const selected = form.vinculacion === v.codigo;
                      return (
                        <button
                          key={v.codigo}
                          type="button"
                          onClick={() => {
                            const nextNivel =
                              v.codigo === 'PLANTA' && form.nivelJerarquico === 'NO_APLICA'
                                ? 'PROFESIONAL'
                                : v.codigo !== 'PLANTA'
                                  ? 'NO_APLICA'
                                  : form.nivelJerarquico;
                            setForm({
                              ...form,
                              vinculacion: v.codigo,
                              nivelJerarquico: nextNivel,
                            });
                          }}
                          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 transition cursor-pointer ${
                            selected
                              ? 'border-brand-600 bg-brand-50 text-brand-800'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isCap && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Nivel Jerárquico {form.vinculacion === 'PLANTA' ? '*' : '(Opcional)'}
                    </label>
                    <select
                      value={form.nivelJerarquico}
                      onChange={(e) => setForm({ ...form, nivelJerarquico: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
                    >
                      {(catalogos?.nivelesJerarquicos || [])
                        .filter((n) =>
                          form.vinculacion === 'PLANTA' ? n.codigo !== 'NO_APLICA' : true
                        )
                        .map((n) => (
                          <option key={n.codigo} value={n.codigo}>
                            {n.label}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Sección 2: Correo Electrónico + Verificación OTP */}
            <div className="space-y-3 pt-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-brand-700 border-b border-slate-100 pb-2">
                2. Correo Electrónico {config?.requireOtp ? 'y Verificación OTP' : ''}
              </h2>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo Electrónico *
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="nombre@correo.com"
                      value={form.correo}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
                    />
                  </div>

                  {config?.requireOtp && otpStep !== 'verified' && (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={otpLoading}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-inst-teal-600 hover:bg-inst-teal-700 text-white text-xs font-extrabold transition shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {otpLoading
                        ? 'Enviando...'
                        : otpStep === 'sent'
                          ? 'Reenviar código'
                          : 'Enviar código OTP'}
                    </button>
                  )}
                </div>
              </div>

              {config?.requireOtp && otpStep === 'sent' && (
                <div className="p-4 rounded-2xl bg-inst-teal-50/80 border border-inst-teal-200 space-y-3">
                  <label className="block text-xs font-extrabold text-inst-teal-950">
                    Ingrese el código de 6 dígitos enviado a su correo:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      className="w-36 px-3.5 py-2.5 rounded-xl border border-inst-teal-300 bg-white text-center font-mono text-base font-extrabold tracking-widest focus:outline-none focus:ring-2 focus:ring-inst-teal-600"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={otpLoading}
                      className="px-4 py-2.5 rounded-xl bg-brand-700 text-white text-xs font-extrabold hover:bg-brand-800 cursor-pointer"
                    >
                      Confirmar Código
                    </button>
                  </div>
                </div>
              )}

              {config?.requireOtp && otpStep === 'verified' && (
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-50 border border-brand-200 text-xs font-extrabold text-brand-800">
                  <CheckCircle2 className="w-4 h-4 text-brand-600" />
                  Identidad de correo verificada ({verifiedEmail})
                </div>
              )}

              {otpMsg.text && otpStep !== 'verified' && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold ${
                    otpMsg.type === 'ok'
                      ? 'bg-inst-teal-50 text-inst-teal-800 border border-inst-teal-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {otpMsg.text}
                </div>
              )}
            </div>

            {/* Sección 3: Firma Manuscrita y Consentimiento Jurídico */}
            <div className="space-y-4 pt-2">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-brand-700 border-b border-slate-100 pb-2">
                3. Firma Electrónica y Autorización Legal
              </h2>

              <SignaturePad onChange={(dataUrl) => setForm({ ...form, firmaDataUrl: dataUrl })} />

              {/* Autorizo tratamiento de datos Ley 1581 (Columna SI / NO del formato oficial) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-700 leading-relaxed">
                  <strong>Autorización Ley 1581 de 2012:</strong> ¿Autoriza el tratamiento de sus
                  datos personales conforme a la Política Institucional de Datos Personales?
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, autorizoDatos: true })}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold border-2 transition cursor-pointer ${
                      form.autorizoDatos
                        ? 'border-brand-600 bg-brand-50 text-brand-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    SÍ AUTORIZO
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, autorizoDatos: false })}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold border-2 transition cursor-pointer ${
                      !form.autorizoDatos
                        ? 'border-rose-600 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    NO
                  </button>
                </div>
              </div>

              {/* Casilla obligatoria de consentimiento de firma electrónica */}
              <label className="flex items-start gap-3 p-4 rounded-2xl bg-brand-50/60 border border-brand-200 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={form.consentimientoFirma}
                  onChange={(e) => setForm({ ...form, consentimientoFirma: e.target.checked })}
                  className="mt-1 w-4 h-4 rounded accent-brand-600 text-brand-600 shrink-0"
                />
                <span className="text-xs text-slate-800 leading-relaxed">
                  <strong className="text-brand-950 block mb-0.5">
                    Consentimiento Obligatorio de Firma Electrónica:
                  </strong>
                  {config?.textoConsentimientoLegal}
                </span>
              </label>
            </div>

            {submitErr && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                {submitErr}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-brand-600 to-inst-teal-600 hover:from-brand-700 hover:to-inst-teal-700 text-white font-extrabold text-sm sm:text-base shadow-xl shadow-brand-600/25 transition cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? 'Estampando firma electrónica y registrando...'
                : 'Firmar y Registrar mi Asistencia'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
