import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cancha } from '../types.ts';
import {
  IconBan,
  IconX,
  IconCalendar,
  IconClock,
  IconLoader2,
  IconAlertCircle,
} from '@tabler/icons-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  canchas: Cancha[];
  fechaPorDefecto: string;
  complejoId?: string;
  onBloqueoCreado: () => void;
}

const MOTIVOS_RAPIDOS = [
  'Mantenimiento de cancha',
  'Torneo / Campeonato oficial',
  'Lluvia o clima adverso',
  'Evento privado empresarial',
];

const HORAS_DISPONIBLES = Array.from({ length: 17 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`);

export const BloquearHorarioModal: React.FC<Props> = ({
  isOpen,
  onClose,
  canchas,
  fechaPorDefecto,
  complejoId,
  onBloqueoCreado,
}) => {
  const [canchaId, setCanchaId] = useState<string>('TODAS');
  const [fecha, setFecha] = useState<string>(fechaPorDefecto);
  const [horaInicio, setHoraInicio] = useState<string>('14:00');
  const [horaFin, setHoraFin] = useState<string>('16:00');
  const [motivo, setMotivo] = useState<string>('Mantenimiento de cancha');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFecha(fechaPorDefecto);
      setError(null);
      if (canchas.length > 0 && canchaId !== 'TODAS' && !canchas.some((c) => c.id === canchaId)) {
        setCanchaId(canchas[0].id);
      }
    }
  }, [isOpen, fechaPorDefecto, canchas]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (horaFin <= horaInicio) {
      setError('La hora de fin debe ser posterior a la hora de inicio.');
      return;
    }

    setCargando(true);
    setError(null);
    try {
      const res = await fetch('/api/bloqueos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cancha_id: canchaId,
          complejo_id: complejoId,
          fecha_inicio: `${fecha}T${horaInicio}:00Z`,
          fecha_fin: `${fecha}T${horaFin}:00Z`,
          motivo: motivo.trim() || 'Mantenimiento preventivo',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo bloquear la franja');
      onBloqueoCreado();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error guardando bloqueo');
    } finally {
      setCargando(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-white rounded-3xl max-w-md w-full overflow-hidden border border-slate-200 shadow-2xl"
        >
          {/* Header */}
          <div className="p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400">
                <IconBan className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Bloquear Franja Horaria</h3>
                <p className="text-xs text-slate-300">Evita reservas por mantenimiento o eventos</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition"
            >
              <IconX className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
            {/* Escenario */}
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Escenario / Recurso</label>
              <select
                value={canchaId}
                onChange={(e) => setCanchaId(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold outline-none focus:border-emerald-600 focus:bg-white transition"
              >
                <option value="TODAS">🏟️ Todas las canchas (Cierre completo)</option>
                {canchas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            {/* Fecha y Horarios */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <IconCalendar className="w-3.5 h-3.5 text-emerald-600" /> Fecha
                </label>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <IconClock className="w-3.5 h-3.5 text-emerald-600" /> Desde
                </label>
                <select
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold text-slate-900 outline-none focus:border-emerald-600"
                >
                  {HORAS_DISPONIBLES.slice(0, -1).map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <IconClock className="w-3.5 h-3.5 text-amber-600" /> Hasta
                </label>
                <select
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold text-slate-900 outline-none focus:border-emerald-600"
                >
                  {HORAS_DISPONIBLES.slice(1).map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Motivos Rápidos */}
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">Motivo del bloqueo</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {MOTIVOS_RAPIDOS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMotivo(m)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                      motivo === m
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Describe el motivo del bloqueo..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                required
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 text-[11px] font-medium">
                <IconAlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={cargando}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {cargando ? (
                  <>
                    <IconLoader2 className="w-4 h-4 animate-spin" />
                    <span>Bloqueando...</span>
                  </>
                ) : (
                  <>
                    <IconBan className="w-4 h-4 text-amber-400" />
                    <span>Confirmar Bloqueo</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
