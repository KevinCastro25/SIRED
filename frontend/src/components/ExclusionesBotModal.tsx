import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  IconLock,
  IconX,
  IconPlus,
  IconSearch,
  IconRefresh,
  IconAlertCircle,
  IconLoader2,
  IconBrandWhatsapp,
  IconCheck,
  IconUserOff,
} from '@tabler/icons-react';

export interface ExclusionBotItem {
  id?: string;
  telefono: string;
  nombre?: string;
  motivo?: string;
  creado_en?: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const ExclusionesBotModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [exclusiones, setExclusiones] = useState<ExclusionBotItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [reactivando, setReactivando] = useState(false);
  const [telefonoNuevo, setTelefonoNuevo] = useState('');
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aReactivar, setAReactivar] = useState<ExclusionBotItem | null>(null);

  const cargarExclusiones = async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await fetch('/api/bot/exclusiones');
      if (!res.ok) throw new Error('No se pudo cargar la lista');
      const data = await res.json();
      setExclusiones(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Error consultando exclusiones');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      cargarExclusiones();
    }
  }, [isOpen]);

  const handleAgregar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telefonoNuevo.trim()) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch('/api/bot/exclusiones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telefono: telefonoNuevo.trim(),
          nombre: nombreNuevo.trim() || undefined,
          motivo: 'Atención manual directa',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Error guardando restricción');
      setTelefonoNuevo('');
      setNombreNuevo('');
      await cargarExclusiones();
    } catch (err: any) {
      setError(err.message || 'No se pudo agregar el número');
    } finally {
      setGuardando(false);
    }
  };

  const handleConfirmarReactivar = async () => {
    if (!aReactivar) return;
    setReactivando(true);
    try {
      const res = await fetch(`/api/bot/exclusiones/${encodeURIComponent(aReactivar.telefono)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setAReactivar(null);
        await cargarExclusiones();
      }
    } catch (err) {
      console.error('Error reactivando número:', err);
    } finally {
      setReactivando(false);
    }
  };

  if (!isOpen) return null;

  const filtradas = exclusiones.filter((item) => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return true;
    return (
      item.telefono.includes(q) ||
      (item.nombre && item.nombre.toLowerCase().includes(q))
    );
  });

  return (
    <>
      <AnimatePresence>
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white rounded-3xl max-w-lg w-full p-6 border border-slate-200 shadow-2xl space-y-4 max-h-[90vh] flex flex-col"
          >
            {/* Encabezado */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shadow-2xs">
                  <IconUserOff className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-slate-900">
                      Números Excluidos del Bot
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      Atención Humana
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    El bot de WhatsApp guardará silencio ante estos contactos para atención manual
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <IconX className="w-4 h-4" />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleAgregar} className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <IconPlus className="w-3.5 h-3.5 text-emerald-600" />
                <span>Silenciar bot para un número</span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Teléfono WhatsApp
                  </label>
                  <input
                    type="tel"
                    placeholder="Ej: 3001234567"
                    value={telefonoNuevo}
                    onChange={(e) => setTelefonoNuevo(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-xs text-slate-900 outline-none focus:border-emerald-600 shadow-2xs"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Nombre o Motivo (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Cliente VIP / Torneo"
                    value={nombreNuevo}
                    onChange={(e) => setNombreNuevo(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 outline-none focus:border-emerald-600 shadow-2xs"
                  />
                </div>
              </div>

              {error && (
                <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                  <IconAlertCircle className="w-3.5 h-3.5" />
                  <span>{error}</span>
                </p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={guardando}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {guardando ? (
                    <>
                      <IconLoader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <IconLock className="w-3.5 h-3.5" />
                      <span>Excluir del Bot</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Buscador */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="relative flex-1">
                <IconSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar por número o nombre..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>
              <span className="text-[11px] text-slate-500 font-semibold shrink-0">
                {exclusiones.length} {exclusiones.length === 1 ? 'excluido' : 'excluidos'}
              </span>
            </div>

            {/* Lista */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[150px] max-h-[280px]">
              {cargando ? (
                <div className="py-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                  <IconLoader2 className="w-4 h-4 animate-spin text-emerald-600" />
                  <span>Cargando exclusiones...</span>
                </div>
              ) : filtradas.length === 0 ? (
                <div className="text-center py-8 text-slate-500 space-y-1 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                  <p className="text-xs font-bold text-slate-700">
                    {busqueda ? 'Sin resultados para la búsqueda' : 'No hay números excluidos'}
                  </p>
                  <p className="text-[11px]">
                    {busqueda ? 'Prueba con otro número o nombre' : 'El bot está atendiendo automáticamente a todos los contactos.'}
                  </p>
                </div>
              ) : (
                filtradas.map((item) => {
                  const telLimpio = item.telefono.replace(/\D/g, '');
                  return (
                    <div
                      key={item.telefono}
                      className="p-3 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-emerald-300 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center text-xs shrink-0">
                          🔒
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {item.nombre || 'Contacto en Atención Manual'}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono">{item.telefono}</span>
                            <a
                              href={`https://wa.me/${telLimpio}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-0.5"
                            >
                              <IconBrandWhatsapp className="w-3 h-3" />
                              <span>Abrir chat</span>
                            </a>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setAReactivar(item)}
                        className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-bold transition flex items-center gap-1 shrink-0"
                      >
                        <IconRefresh className="w-3 h-3 text-emerald-700" />
                        <span>Reactivar Bot</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      </AnimatePresence>

      {/* Confirmación de Reactivación */}
      <AnimatePresence>
        {aReactivar && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl max-w-sm w-full p-5 border border-slate-200 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                  <IconCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900">¿Reactivar bot para este contacto?</h4>
                  <p className="text-[11px] text-slate-500 font-mono">{aReactivar.telefono}</p>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                El asistente automático volverá a responder los mensajes entrantes de este número.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAReactivar(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={reactivando}
                  onClick={handleConfirmarReactivar}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition disabled:opacity-50"
                >
                  {reactivando ? 'Reactivando...' : 'Sí, Reactivar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
