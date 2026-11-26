import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cancha, Reserva } from '../types.ts';
import {
  IconX,
  IconCheck,
  IconBan,
  IconBrandWhatsapp,
  IconClock,
  IconUser,
  IconPhone,
  IconCoin,
  IconAlertTriangle,
  IconUserOff,
  IconLoader2,
  IconAdjustmentsHorizontal,
} from '@tabler/icons-react';

interface Props {
  isOpen: boolean;
  reserva: Reserva | null;
  cancha?: Cancha;
  onClose: () => void;
  onActualizado: () => void;
  onAbrirDetalleCompleto: () => void;
}

export const DetalleReservaPopover: React.FC<Props> = ({
  isOpen,
  reserva,
  cancha,
  onClose,
  onActualizado,
  onAbrirDetalleCompleto,
}) => {
  const [procesando, setProcesando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!isOpen || !reserva) return null;

  const esConfirmada = reserva.estado === 'confirmada' || reserva.estado === 'completada';
  const esPendiente = reserva.estado === 'pendiente_pago';
  const esBloqueo = reserva.estado === 'bloqueada';
  const tieneAlerta = reserva.notas?.includes('ALERTA FRAUDE');

  const formatHora = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'UTC',
      });
    } catch {
      return iso.split('T')[1]?.slice(0, 5) || '--:--';
    }
  };

  const formatFecha = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('es-CO', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    } catch {
      return iso.split('T')[0];
    }
  };

  const formatPesos = (v: number) =>
    new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v || 0);

  const ejecutarAccion = async (url: string, method: 'PATCH' | 'POST', body: any) => {
    setProcesando(true);
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('Error ejecutando acción');
      onActualizado();
      onClose();
    } catch (e: any) {
      setFeedback(e.message || 'Error procesando solicitud');
    } finally {
      setProcesando(false);
    }
  };

  const silenciarBotCliente = async () => {
    const tel = reserva.clientes?.telefono_wa;
    if (!tel) return;
    setProcesando(true);
    try {
      const res = await fetch('/api/bot/exclusiones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telefono: tel,
          nombre: reserva.clientes?.nombre || 'Cliente desde calendario',
          motivo: 'Silenciado desde detalle rápido',
        }),
      });
      if (res.ok) {
        setFeedback('Bot silenciado para este número (atención manual activa).');
      }
    } catch {
      setFeedback('No se pudo silenciar el bot.');
    } finally {
      setProcesando(false);
    }
  };

  const telLimpio = reserva.clientes?.telefono_wa?.replace(/\D/g, '') || '';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs" onClick={onClose}>
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 8 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-3xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden"
        >
          {/* Header contextual */}
          <div
            className={`p-4 flex items-center justify-between border-b ${
              esBloqueo
                ? 'bg-slate-900 text-white border-slate-800'
                : tieneAlerta
                ? 'bg-rose-50 text-rose-950 border-rose-200'
                : esPendiente
                ? 'bg-amber-50 text-amber-950 border-amber-200'
                : 'bg-emerald-50 text-emerald-950 border-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  esBloqueo
                    ? 'bg-white/10 text-amber-400'
                    : tieneAlerta
                    ? 'bg-rose-100 text-rose-700'
                    : esPendiente
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {esBloqueo ? (
                  <IconBan className="w-5 h-5" />
                ) : tieneAlerta ? (
                  <IconAlertTriangle className="w-5 h-5" />
                ) : esPendiente ? (
                  <IconClock className="w-5 h-5" />
                ) : (
                  <IconCheck className="w-5 h-5" />
                )}
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 block">
                  {esBloqueo
                    ? 'Franja Bloqueada'
                    : tieneAlerta
                    ? 'Alerta Antifraude IA'
                    : esPendiente
                    ? 'Anticipo Pendiente'
                    : reserva.estado === 'completada'
                    ? 'Turno Completado'
                    : 'Reserva Confirmada'}
                </span>
                <h4 className="font-bold text-sm leading-tight truncate max-w-[210px]">
                  {cancha?.nombre || reserva.canchas?.nombre || 'Escenario'}
                </h4>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-black/10 transition"
              title="Cerrar"
            >
              <IconX className="w-4 h-4" />
            </button>
          </div>

          {/* Cuerpo */}
          <div className="p-5 space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Fecha</span>
                <span className="font-semibold text-slate-800 capitalize">{formatFecha(reserva.fecha_inicio)}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Horario</span>
                <span className="font-mono font-bold text-slate-900">
                  {formatHora(reserva.fecha_inicio)} - {formatHora(reserva.fecha_fin)}
                </span>
              </div>
            </div>

            {!esBloqueo && (
              <div className="space-y-2 px-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <IconUser className="w-3.5 h-3.5 text-slate-400" /> Cliente
                  </span>
                  <span className="font-bold text-slate-900">
                    {reserva.clientes?.nombre || 'Reserva Manual'}
                  </span>
                </div>

                {reserva.clientes?.telefono_wa && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <IconPhone className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
                    </span>
                    <span className="font-mono text-slate-700 font-semibold">
                      {reserva.clientes.telefono_wa}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <IconCoin className="w-3.5 h-3.5 text-emerald-600" /> Valor / Anticipo
                  </span>
                  <div className="text-right font-mono">
                    <span className="font-bold text-slate-900">{formatPesos(reserva.valor_total)}</span>
                    <span className="text-[10px] text-emerald-700 block">
                      Anticipo: {formatPesos(reserva.valor_anticipo_requerido)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {reserva.notas && (
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                <strong className="text-slate-800 block text-[10px] uppercase mb-0.5">Notas</strong>
                {reserva.notas}
              </div>
            )}

            {feedback && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                {feedback}
              </div>
            )}

            {/* Acciones Rápidas */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {esPendiente && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={procesando}
                    onClick={() =>
                      ejecutarAccion(`/api/reservas/${reserva.id}/aprobar-anticipo`, 'PATCH', {
                        notas_admin: 'Aprobado rápidamente desde visor',
                      })
                    }
                    className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {procesando ? <IconLoader2 className="w-3.5 h-3.5 animate-spin" /> : <IconCheck className="w-3.5 h-3.5" />}
                    <span>Aprobar</span>
                  </button>
                  <button
                    disabled={procesando}
                    onClick={() =>
                      ejecutarAccion(`/api/reservas/${reserva.id}/rechazar-anticipo`, 'PATCH', {
                        motivo: 'Rechazado desde visor de turnos',
                      })
                    }
                    className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <IconX className="w-3.5 h-3.5" />
                    <span>Rechazar</span>
                  </button>
                </div>
              )}

              {esConfirmada && (
                <div className="grid grid-cols-2 gap-2">
                  {reserva.estado !== 'completada' && (
                    <button
                      disabled={procesando}
                      onClick={() =>
                        ejecutarAccion(`/api/reservas/${reserva.id}/estado`, 'PATCH', { estado: 'completada' })
                      }
                      className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <IconCheck className="w-3.5 h-3.5" />
                      <span>Completar</span>
                    </button>
                  )}
                  <button
                    disabled={procesando}
                    onClick={() =>
                      ejecutarAccion(`/api/reservas/${reserva.id}/estado`, 'PATCH', { estado: 'cancelada' })
                    }
                    className={`py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                      reserva.estado === 'completada' ? 'col-span-2' : ''
                    }`}
                  >
                    <IconX className="w-3.5 h-3.5" />
                    <span>Cancelar Turno</span>
                  </button>
                </div>
              )}

              {esBloqueo && (
                <button
                  disabled={procesando}
                  onClick={() =>
                    ejecutarAccion(`/api/reservas/${reserva.id}/estado`, 'PATCH', { estado: 'cancelada' })
                  }
                  className="w-full py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <IconCheck className="w-3.5 h-3.5" />
                  <span>Liberar Franja Bloqueada</span>
                </button>
              )}

              {telLimpio && (
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`https://wa.me/${telLimpio}`}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-xl transition flex items-center justify-center gap-1.5"
                  >
                    <IconBrandWhatsapp className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    disabled={procesando}
                    onClick={silenciarBotCliente}
                    className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                    title="Añadir número a exclusiones del bot"
                  >
                    <IconUserOff className="w-3.5 h-3.5" />
                    <span>Silenciar Bot</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onAbrirDetalleCompleto}
                className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition flex items-center justify-center gap-1.5"
              >
                <IconAdjustmentsHorizontal className="w-3.5 h-3.5" />
                <span>Ver Ficha Completa</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
