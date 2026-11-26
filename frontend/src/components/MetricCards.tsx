import React from 'react';
import { motion } from 'framer-motion';
import {
  IconCoin,
  IconShieldCheck,
  IconCalendarEvent,
  IconBrandWhatsapp,
  IconArrowUpRight,
  IconBolt,
  IconQrcode,
} from '@tabler/icons-react';
import { Metricas } from '../types.ts';

interface Props {
  metricas: Metricas;
  periodo?: 'hoy' | 'semana' | 'mes';
  whatsappConectado?: boolean;
  whatsappStatus?: string;
  onAbrirQr?: () => void;
}

export const MetricCards: React.FC<Props> = ({
  metricas,
  periodo = 'semana',
  whatsappConectado = false,
  whatsappStatus = 'DESCONECTADO',
  onAbrirQr,
}) => {
  const formatPesos = (val: number) =>
    new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(val);

  const etiquetaPeriodo =
    periodo === 'hoy' ? 'Hoy' : periodo === 'mes' ? 'Este Mes' : 'Esta Semana';

  const tasaConfirmacion =
    metricas.total_reservas > 0
      ? Math.round((metricas.reservas_confirmadas / metricas.total_reservas) * 100)
      : 0;

  const pctAnticipo =
    metricas.ingresos_estimados > 0
      ? Math.min(100, Math.round((metricas.anticipos_recaudados / metricas.ingresos_estimados) * 100))
      : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* 1. Ingresos Totales */}
      <motion.div
        whileHover={{ y: -3 }}
        transition={{ duration: 0.2 }}
        className="relative overflow-hidden bg-gradient-to-br from-white via-white to-emerald-50/70 border border-slate-200/90 rounded-2xl p-5 shadow-sm"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ingresos Estimados
            </span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100/80 text-emerald-800 border border-emerald-200">
              {etiquetaPeriodo}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
            <IconCoin className="w-5 h-5" />
          </div>
        </div>
        <div className="space-y-1.5">
          <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight font-mono">
            {formatPesos(metricas.ingresos_estimados)}
          </h3>
          <p className="text-[11px] text-emerald-700 flex items-center gap-1 font-semibold">
            <IconArrowUpRight className="w-3.5 h-3.5" /> Turnos confirmados ({etiquetaPeriodo.toLowerCase()})
          </p>
        </div>
      </motion.div>

      {/* 2. Anticipos en Caja */}
      <motion.div
        whileHover={{ y: -3 }}
        transition={{ duration: 0.2 }}
        className="relative overflow-hidden bg-gradient-to-br from-white via-white to-sky-50/70 border border-slate-200/90 rounded-2xl p-5 shadow-sm"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Anticipos Recaudados
            </span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sky-100/80 text-sky-800 border border-sky-200">
              {pctAnticipo}%
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
            <IconShieldCheck className="w-5 h-5" />
          </div>
        </div>
        <div className="space-y-2">
          <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight font-mono">
            {formatPesos(metricas.anticipos_recaudados)}
          </h3>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-teal-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.max(pctAnticipo, metricas.anticipos_recaudados > 0 ? 8 : 0)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 flex items-center gap-1 font-medium">
            <IconBolt className="w-3.5 h-3.5 text-sky-600" /> Nequi / Daviplata validado por IA
          </p>
        </div>
      </motion.div>

      {/* 3. Partidos / Reservas */}
      <motion.div
        whileHover={{ y: -3 }}
        transition={{ duration: 0.2 }}
        className="relative overflow-hidden bg-gradient-to-br from-white via-white to-indigo-50/70 border border-slate-200/90 rounded-2xl p-5 shadow-sm"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Reservas Confirmadas
            </span>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-100/80 text-indigo-800 border border-indigo-200">
              {tasaConfirmacion}% éxito
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
            <IconCalendarEvent className="w-5 h-5" />
          </div>
        </div>
        <div className="space-y-2">
          <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {metricas.reservas_confirmadas}{' '}
            <span className="text-xs font-semibold text-slate-500">
              de {metricas.total_reservas} turnos
            </span>
          </h3>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.max(tasaConfirmacion, metricas.reservas_confirmadas > 0 ? 8 : 0)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            Efectividad de cierre ({etiquetaPeriodo.toLowerCase()})
          </p>
        </div>
      </motion.div>

      {/* 4. Estado Bot WhatsApp QR */}
      <motion.div
        whileHover={{ y: -3 }}
        transition={{ duration: 0.2 }}
        onClick={onAbrirQr}
        className={`relative overflow-hidden bg-gradient-to-br border rounded-2xl p-5 shadow-sm transition ${
          whatsappConectado
            ? 'from-white via-emerald-50/30 to-teal-50 border-emerald-200'
            : 'from-white via-amber-50/30 to-orange-50/70 border-amber-200'
        } ${onAbrirQr ? 'cursor-pointer' : ''}`}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Bot WhatsApp QR
          </span>
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs ${
              whatsappConectado ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
            }`}
          >
            <IconBrandWhatsapp className="w-5 h-5" />
          </div>
        </div>
        <div className="space-y-1.5">
          <h3
            className={`text-base font-extrabold tracking-tight flex items-center gap-2 ${
              whatsappConectado ? 'text-emerald-800' : 'text-amber-800'
            }`}
          >
            <span>
              {whatsappConectado
                ? 'Conectado en Vivo'
                : whatsappStatus === 'ESPERANDO_QR'
                ? 'Esperando Escaneo'
                : 'Pendiente Vincular'}
            </span>
            <span
              className={`w-2.5 h-2.5 rounded-full inline-block animate-pulse ${
                whatsappConectado ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
          </h3>
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11px] text-slate-600 font-medium">
              {whatsappConectado ? 'Atención 24/7 activa' : 'Toca para escanear QR'}
            </span>
            {onAbrirQr && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-700 shadow-2xs">
                <IconQrcode className="w-3 h-3 text-emerald-600" /> QR
              </span>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
