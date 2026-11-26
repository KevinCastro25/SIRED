import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  IconBrandWhatsapp,
  IconX,
  IconRefresh,
  IconExternalLink,
  IconDeviceMobile,
  IconCheck,
  IconAlertCircle,
  IconUnlink,
  IconQrcode,
  IconPlugConnected,
} from '@tabler/icons-react';

interface WhatsAppStatusData {
  status: 'CONECTADO' | 'ESPERANDO_QR' | 'DESCONECTADO' | 'CONECTANDO' | string;
  qr?: string | null;
  usuarioConectado?: string | null;
  tieneQr?: boolean;
  proveedor?: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onStatusChange?: (conectado: boolean, status?: string) => void;
}

export const WhatsAppVinculacionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onStatusChange,
}) => {
  const [data, setData] = useState<WhatsAppStatusData | null>(null);
  const [cargando, setCargando] = useState(false);
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [errorFetch, setErrorFetch] = useState<string | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const consultarEstado = async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setErrorFetch(null);
    try {
      const res = await fetch(`/api/baileys/status?_t=${Date.now()}`);
      if (!res.ok) throw new Error('Error de conexión con el backend');
      const json: WhatsAppStatusData = await res.json();
      setData(json);

      const estaConectado = json.status === 'CONECTADO';
      if (onStatusChange) onStatusChange(estaConectado, json.status);
    } catch (err: any) {
      if (!silencioso) setErrorFetch(err.message || 'No se pudo consultar el estado del bot');
    } finally {
      if (!silencioso) setCargando(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      consultarEstado(false);
      pollingRef.current = setInterval(() => {
        consultarEstado(true);
      }, 3500);
    } else if (pollingRef.current) {
      clearInterval(pollingRef.current);
    }

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [isOpen]);

  const handleDesvincular = async () => {
    if (!window.confirm('¿Desvincular la sesión actual de WhatsApp? El bot dejará de responder hasta escanear un nuevo código QR.')) {
      return;
    }

    setProcesandoAccion(true);
    try {
      await fetch('/api/baileys/relink', { method: 'POST' });
      setTimeout(() => consultarEstado(false), 1500);
    } catch (e) {
      console.error('Error desvinculando WhatsApp:', e);
    } finally {
      setProcesandoAccion(false);
    }
  };

  const handleReconectar = async () => {
    setProcesandoAccion(true);
    try {
      await fetch('/api/baileys/reconnect', { method: 'POST' });
      setTimeout(() => consultarEstado(false), 1500);
    } catch (e) {
      console.error('Error reconectando WhatsApp:', e);
    } finally {
      setProcesandoAccion(false);
    }
  };

  if (!isOpen) return null;

  const statusActual = data?.status || 'CONSULTANDO';
  const qrActual = data?.qr || null;
  const usuarioActual = data?.usuarioConectado || null;

  const estaConectado = statusActual === 'CONECTADO';
  const esperandoQr = statusActual === 'ESPERANDO_QR' && !!qrActual;

  const qrImageUrl = qrActual
    ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(qrActual)}`
    : null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Encabezado */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-50 via-teal-50 to-white border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <IconBrandWhatsapp className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base sm:text-lg flex items-center gap-2">
                  <span>Vincular Bot WhatsApp</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    QR Directo
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Conecta tu línea sin necesidad de Meta Cloud API
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-200/60 text-slate-500 hover:text-slate-900 transition"
              title="Cerrar ventana"
            >
              <IconX className="w-5 h-5" />
            </button>
          </div>

          {/* Cuerpo */}
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
            {/* Estado de Conexión */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-3 w-3">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      estaConectado ? 'bg-emerald-400' : esperandoQr ? 'bg-amber-400' : 'bg-slate-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-3 w-3 ${
                      estaConectado ? 'bg-emerald-500' : esperandoQr ? 'bg-amber-500' : 'bg-slate-500'
                    }`}
                  />
                </span>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Estado del Canal
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {estaConectado
                      ? 'Conectado y Operativo'
                      : esperandoQr
                      ? 'Esperando Escaneo del QR'
                      : cargando
                      ? 'Consultando servidor...'
                      : statusActual}
                  </p>
                </div>
              </div>

              <button
                onClick={() => consultarEstado(false)}
                disabled={cargando}
                className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition shadow-2xs disabled:opacity-50"
                title="Actualizar estado ahora"
              >
                <IconRefresh className={`w-4 h-4 ${cargando ? 'animate-spin text-emerald-600' : ''}`} />
              </button>
            </div>

            {errorFetch && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <IconAlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorFetch}</span>
              </div>
            )}

            {/* Caso 1: CONECTADO */}
            {estaConectado && (
              <div className="py-4 text-center space-y-3">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center border-2 border-emerald-300 shadow-xs">
                  <IconCheck className="w-9 h-9 stroke-[2.5]" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-base text-slate-900">
                    ¡Bot SIRED conectado y activo!
                  </h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    El número vinculado está respondiendo reservas, recibiendo comprobantes para auditoría IA y enviando recordatorios.
                  </p>
                  {usuarioActual && (
                    <div className="inline-block mt-2 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-xs rounded-full font-bold">
                      📱 +{usuarioActual.split(':')[0]}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Caso 2: ESPERANDO_QR */}
            {esperandoQr && qrImageUrl && (
              <div className="space-y-3 text-center">
                <div className="bg-slate-50 p-3 rounded-2xl border-2 border-dashed border-emerald-300 flex flex-col items-center justify-center min-h-[260px]">
                  <img
                    src={qrImageUrl}
                    alt="Código QR WhatsApp Bot"
                    className="w-56 h-56 rounded-xl shadow-xs bg-white p-2 object-contain"
                  />
                  <span className="text-[11px] text-slate-500 mt-2 font-medium flex items-center gap-1">
                    <IconQrcode className="w-3.5 h-3.5 text-emerald-600" />
                    Se refresca automáticamente cada 3.5 segundos
                  </span>
                </div>

                <div className="bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200 text-left text-xs text-emerald-950 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-xs text-emerald-900">
                    <IconDeviceMobile className="w-4 h-4 text-emerald-600" />
                    Cómo vincular tu WhatsApp:
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-700">
                    <li>Abre <strong>WhatsApp</strong> en el celular del negocio.</li>
                    <li>Ve a <strong>Ajustes</strong> o <strong>Menú (⋮)</strong>.</li>
                    <li>Toca <strong>Dispositivos vinculados</strong>.</li>
                    <li>Toca <strong>Vincular un dispositivo</strong> y apunta al QR.</li>
                  </ol>
                </div>
              </div>
            )}

            {/* Caso 3: CONECTANDO / DESCONECTADO SIN QR */}
            {!estaConectado && !esperandoQr && (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
                  <IconRefresh className="w-6 h-6 animate-spin" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900">
                    Generando código QR de vinculación...
                  </h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    Conectando el servicio de WhatsApp Web en el servidor. Espera unos segundos o presiona Reconectar.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Pie de Acciones */}
          <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <a
              href="/qr"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
              title="Abrir página dedicada del QR"
            >
              <IconExternalLink className="w-3.5 h-3.5" />
              <span>Abrir /qr</span>
            </a>

            <div className="flex items-center gap-2">
              {!estaConectado && (
                <button
                  type="button"
                  onClick={handleReconectar}
                  disabled={procesandoAccion}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition disabled:opacity-50"
                >
                  <IconPlugConnected className="w-3.5 h-3.5" />
                  <span>Reconectar</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDesvincular}
                disabled={procesandoAccion}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition disabled:opacity-50"
                title="Desvincular sesión actual para generar nuevo QR"
              >
                <IconUnlink className="w-3.5 h-3.5" />
                <span>{procesandoAccion ? 'Procesando...' : 'Nuevo QR'}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl border border-slate-200 transition shadow-2xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
