import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Complejo } from '../types.ts';
import {
  IconSettings,
  IconX,
  IconCheck,
  IconLoader2,
  IconAlertCircle,
  IconBuilding,
  IconClock,
  IconCoin,
  IconRobot,
} from '@tabler/icons-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  complejo?: Complejo;
  onGuardado: (actualizado: Complejo) => void;
}

export const ConfiguracionNegocioModal: React.FC<Props> = ({
  isOpen,
  onClose,
  complejo,
  onGuardado,
}) => {
  const [tab, setTab] = useState<'general' | 'pagos' | 'bot'>('general');
  const [nombre, setNombre] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefonoWhatsapp, setTelefonoWhatsapp] = useState('');
  const [telefonoAdmin, setTelefonoAdmin] = useState('');
  const [horaApertura, setHoraApertura] = useState('07:00');
  const [horaCierre, setHoraCierre] = useState('23:00');
  const [duracionTurno, setDuracionTurno] = useState(60);
  const [porcentajeAnticipo, setPorcentajeAnticipo] = useState(50);
  const [nequiNumero, setNequiNumero] = useState('');
  const [daviplataNumero, setDaviplataNumero] = useState('');
  const [titularCuenta, setTitularCuenta] = useState('');
  const [informacionFaq, setInformacionFaq] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState(false);

  useEffect(() => {
    if (isOpen && complejo) {
      setNombre(complejo.nombre || '');
      setCiudad(complejo.ciudad || '');
      setDireccion(complejo.direccion || '');
      setTelefonoWhatsapp(complejo.telefono_whatsapp || '');
      setTelefonoAdmin(complejo.telefono_admin || '');
      setHoraApertura(complejo.hora_apertura?.slice(0, 5) || '07:00');
      setHoraCierre(complejo.hora_cierre?.slice(0, 5) || '23:00');
      setDuracionTurno(Number(complejo.duracion_turno_minutos || 60));
      setPorcentajeAnticipo(
        complejo.porcentaje_anticipo_minimo !== undefined
          ? Number(complejo.porcentaje_anticipo_minimo)
          : 50
      );
      setNequiNumero(complejo.nequi_numero || '');
      setDaviplataNumero(complejo.daviplata_numero || '');
      setTitularCuenta(complejo.titular_cuenta || '');
      setInformacionFaq(complejo.informacion_faq || '');
      setError(null);
      setExito(false);
    }
  }, [isOpen, complejo]);

  if (!isOpen || !complejo) return null;

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    setExito(false);

    try {
      const payload = {
        nombre: nombre.trim(),
        ciudad: ciudad.trim() || null,
        direccion: direccion.trim() || null,
        telefono_whatsapp: telefonoWhatsapp.trim(),
        telefono_admin: telefonoAdmin.trim() || null,
        hora_apertura: `${horaApertura}:00`,
        hora_cierre: `${horaCierre}:00`,
        duracion_turno_minutos: Number(duracionTurno) || 60,
        porcentaje_anticipo_minimo: Math.min(100, Math.max(0, Number(porcentajeAnticipo) || 0)),
        nequi_numero: nequiNumero.trim() || null,
        daviplata_numero: daviplataNumero.trim() || null,
        titular_cuenta: titularCuenta.trim() || 'Administrador',
        informacion_faq: informacionFaq.trim() || null,
      };

      const res = await fetch(`/api/complejos/${complejo.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la configuración');

      setExito(true);
      onGuardado(data);
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: any) {
      setError(err.message || 'Error guardando configuración');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="p-5 bg-gradient-to-r from-slate-900 to-emerald-950 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                <IconSettings className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Configuración del Negocio</h3>
                <p className="text-xs text-slate-300">{complejo.nombre}</p>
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

          {/* Tabs internas */}
          <div className="px-5 pt-4 bg-slate-50 border-b border-slate-200 flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setTab('general')}
              className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition ${
                tab === 'general'
                  ? 'border-emerald-600 text-emerald-800 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <IconBuilding className="w-3.5 h-3.5" />
              <span>General & Horarios</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('pagos')}
              className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition ${
                tab === 'pagos'
                  ? 'border-emerald-600 text-emerald-800 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <IconCoin className="w-3.5 h-3.5" />
              <span>Anticipos & Recaudo</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('bot')}
              className={`px-3.5 py-2 rounded-t-xl font-bold flex items-center gap-1.5 border-b-2 transition ${
                tab === 'bot'
                  ? 'border-emerald-600 text-emerald-800 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <IconRobot className="w-3.5 h-3.5" />
              <span>Conocimiento IA / FAQ</span>
            </button>
          </div>

          <form onSubmit={handleGuardar} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {tab === 'general' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">Nombre del Negocio</label>
                    <input
                      type="text"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold outline-none focus:border-emerald-600 focus:bg-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Ciudad</label>
                    <input
                      type="text"
                      value={ciudad}
                      onChange={(e) => setCiudad(e.target.value)}
                      placeholder="Ej: Bogotá / Pereira"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Dirección</label>
                    <input
                      type="text"
                      value={direccion}
                      onChange={(e) => setDireccion(e.target.value)}
                      placeholder="Calle 127 # 45-20"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Teléfono WhatsApp del Negocio</label>
                    <input
                      type="tel"
                      value={telefonoWhatsapp}
                      onChange={(e) => setTelefonoWhatsapp(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Teléfono Administrador (Soporte)</label>
                    <input
                      type="tel"
                      value={telefonoAdmin}
                      onChange={(e) => setTelefonoAdmin(e.target.value)}
                      placeholder="3001234567"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <p className="font-bold text-slate-800 flex items-center gap-1.5">
                    <IconClock className="w-4 h-4 text-emerald-600" />
                    <span>Jornada Operativa y Duración de Turnos</span>
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">Apertura</label>
                      <input
                        type="time"
                        value={horaApertura}
                        onChange={(e) => setHoraApertura(e.target.value)}
                        className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl font-mono font-semibold text-slate-900 outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">Cierre</label>
                      <input
                        type="time"
                        value={horaCierre}
                        onChange={(e) => setHoraCierre(e.target.value)}
                        className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl font-mono font-semibold text-slate-900 outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">Turno (min)</label>
                      <select
                        value={duracionTurno}
                        onChange={(e) => setDuracionTurno(Number(e.target.value))}
                        className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-xl font-mono font-semibold text-slate-900 outline-none focus:border-emerald-600"
                      >
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>60 min</option>
                        <option value={90}>90 min</option>
                        <option value={120}>120 min</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'pagos' && (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-emerald-950">Porcentaje de Anticipo Requerido</label>
                    <span className="text-sm font-extrabold font-mono text-emerald-700 bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200">
                      {porcentajeAnticipo}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={porcentajeAnticipo}
                    onChange={(e) => setPorcentajeAnticipo(Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                  <p className="text-[11px] text-emerald-800">
                    {porcentajeAnticipo === 0
                      ? 'Sin cobro anticipado: el bot confirmará los turnos de forma inmediata.'
                      : `El bot solicitará el ${porcentajeAnticipo}% de anticipo y validará el comprobante con IA.`}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Número Nequi</label>
                    <input
                      type="text"
                      value={nequiNumero}
                      onChange={(e) => setNequiNumero(e.target.value)}
                      placeholder="3001234567"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Número Daviplata</label>
                    <input
                      type="text"
                      value={daviplataNumero}
                      onChange={(e) => setDaviplataNumero(e.target.value)}
                      placeholder="3001234567"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">Titular de la Cuenta</label>
                    <input
                      type="text"
                      value={titularCuenta}
                      onChange={(e) => setTitularCuenta(e.target.value)}
                      placeholder="Nombre que aparece en el comprobante"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === 'bot' && (
              <div className="space-y-2.5">
                <label className="font-bold text-slate-800 block">
                  Información / Preguntas Frecuentes para el Recepcionista IA
                </label>
                <p className="text-[11px] text-slate-500">
                  El bot de WhatsApp usará este texto para responder dudas sobre parqueadero, reglamento, alquiler de implementos, ubicación o servicios adicionales.
                </p>
                <textarea
                  rows={8}
                  value={informacionFaq}
                  onChange={(e) => setInformacionFaq(e.target.value)}
                  placeholder="UBICACIÓN: ...&#10;PARQUEADERO: ...&#10;SERVICIOS: ..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 outline-none focus:border-emerald-600 focus:bg-white leading-relaxed"
                />
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 text-[11px] font-semibold">
                <IconAlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {exito && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-[11px] font-bold">
                <IconCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>¡Configuración guardada correctamente!</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
              >
                {guardando ? (
                  <>
                    <IconLoader2 className="w-4 h-4 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <IconCheck className="w-4 h-4" />
                    <span>Guardar Cambios</span>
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
