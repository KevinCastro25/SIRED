import React, { useState, useRef, useEffect } from 'react';
import { Cancha, Reserva } from '../types.ts';
import {
  IconCheck,
  IconClock,
  IconBan,
  IconUser,
  IconPhone,
  IconChevronLeft,
  IconChevronRight,
  IconCalendar,
  IconSparkles,
  IconChevronDown,
  IconLayoutGrid,
  IconCalendarEvent,
} from '@tabler/icons-react';

interface Props {
  canchas: Cancha[];
  reservas: Reserva[];
  fechaSeleccionada: string;
  tipoNegocio?: string;
  onCambiarFecha: (fecha: string) => void;
  onSeleccionarTurno: (cancha: Cancha, horaInicio: string, horaFin: string, reservaExistente?: Reserva) => void;
  onAbrirBloqueo?: () => void;
}

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const DIAS_CORTO = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DIAS_SEMANA_LABEL = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const CalendarView: React.FC<Props> = ({
  canchas,
  reservas,
  fechaSeleccionada,
  tipoNegocio,
  onCambiarFecha,
  onSeleccionarTurno,
  onAbrirBloqueo,
}) => {
  const [vista, setVista] = useState<'dia' | 'semana'>('dia');
  const [canchaFiltroSemana, setCanchaFiltroSemana] = useState<string>('TODAS');
  const [calendarioAbierto, setCalendarioAbierto] = useState(false);
  const [mesVista, setMesVista] = useState<Date>(() => new Date(`${fechaSeleccionada}T12:00:00`));
  const selectorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMesVista(new Date(`${fechaSeleccionada}T12:00:00`));
  }, [fechaSeleccionada]);

  useEffect(() => {
    if (canchaFiltroSemana !== 'TODAS' && !canchas.some((c) => c.id === canchaFiltroSemana)) {
      setCanchaFiltroSemana('TODAS');
    }
  }, [canchas, canchaFiltroSemana]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (selectorRef.current && !selectorRef.current.contains(e.target as Node)) {
        setCalendarioAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const horas = Array.from({ length: 16 }, (_, i) => {
    const h = i + 7;
    const inicio = `${h.toString().padStart(2, '0')}:00`;
    const fin = `${(h + 1).toString().padStart(2, '0')}:00`;
    return { inicio, fin };
  });

  const toDateStr = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const formatearFecha = (fechaStr: string) => {
    const d = new Date(fechaStr + 'T12:00:00');
    return d.toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  const formatearFechaCorta = (fechaStr: string) => {
    const d = new Date(fechaStr + 'T12:00:00');
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const moverPeriodo = (direccion: -1 | 1) => {
    const d = new Date(fechaSeleccionada + 'T12:00:00');
    d.setDate(d.getDate() + (vista === 'semana' ? direccion * 7 : direccion));
    onCambiarFecha(toDateStr(d));
  };

  const hoyStr = toDateStr(new Date());
  const esHoy = fechaSeleccionada === hoyStr;

  // 7 días de la semana activa (Lunes a Domingo)
  const diasSemana = (() => {
    const base = new Date(fechaSeleccionada + 'T12:00:00');
    const diaSem = base.getDay();
    const diffLunes = diaSem === 0 ? -6 : 1 - diaSem;
    const lunes = new Date(base);
    lunes.setDate(base.getDate() + diffLunes);

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(lunes);
      d.setDate(lunes.getDate() + i);
      const fechaStr = toDateStr(d);
      return {
        fechaStr,
        etiqueta: DIAS_SEMANA_LABEL[i],
        diaNum: d.getDate(),
        mesCorto: MESES_ES[d.getMonth()].slice(0, 3),
        esHoy: fechaStr === hoyStr,
        esSeleccionado: fechaStr === fechaSeleccionada,
      };
    });
  })();

  const generarCeldasMes = () => {
    const year = mesVista.getFullYear();
    const month = mesVista.getMonth();
    const primerDia = new Date(year, month, 1);
    const ultimoDia = new Date(year, month + 1, 0);
    const offsetLunes = (primerDia.getDay() + 6) % 7;

    const celdas: Array<{ fechaStr: string; dia: number } | null> = [];
    for (let i = 0; i < offsetLunes; i++) celdas.push(null);
    for (let d = 1; d <= ultimoDia.getDate(); d++) {
      const fechaStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      celdas.push({ fechaStr, dia: d });
    }
    return celdas;
  };

  const getDeporteColor = (deporte: string) => {
    if (tipoNegocio === 'barberia') {
      return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', badge: '💈 Puesto Barbero' };
    }
    if (tipoNegocio === 'belleza_unas') {
      return { bg: 'bg-pink-50', text: 'text-pink-800', border: 'border-pink-200', badge: '💅 Estación Spa' };
    }
    if (tipoNegocio === 'salud' || tipoNegocio === 'consultorio') {
      return { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', badge: '🩺 Consultorio' };
    }

    switch (deporte) {
      case 'padel':
        return { bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200', badge: '🎾 Pádel' };
      case 'futbol_8':
      case 'futbol_11':
        return { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', badge: '⚽ Fútbol Grande' };
      case 'tenis':
        return { bg: 'bg-lime-50', text: 'text-lime-800', border: 'border-lime-200', badge: '🎾 Tenis' };
      case 'voley':
        return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', badge: '🏐 Vóley Playa' };
      default:
        return { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', badge: '⚽ Fútbol 5' };
    }
  };

  const rangoSemanaTexto = `${diasSemana[0].diaNum} ${diasSemana[0].mesCorto} – ${diasSemana[6].diaNum} ${diasSemana[6].mesCorto}`;

  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-sm flex flex-col border border-slate-200">
      {/* Barra de Control de Fecha, Vista Día/Semana y Acciones Rápidas */}
      <div className="p-3.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Vista Día / Semana */}
          <div className="flex items-center bg-slate-100 rounded-xl p-0.5 border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setVista('dia')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
                vista === 'dia'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <IconCalendarEvent className="w-3.5 h-3.5" />
              <span>Día</span>
            </button>
            <button
              type="button"
              onClick={() => setVista('semana')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
                vista === 'semana'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <IconLayoutGrid className="w-3.5 h-3.5" />
              <span>Semana</span>
            </button>
          </div>

          {/* Flechas Anterior / Hoy / Siguiente */}
          <div className="flex items-center bg-slate-100 rounded-xl p-0.5 border border-slate-200">
            <button
              onClick={() => moverPeriodo(-1)}
              className="p-1.5 hover:bg-white rounded-lg text-slate-600 hover:text-slate-900 transition"
              title={vista === 'semana' ? 'Semana anterior' : 'Día anterior'}
            >
              <IconChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onCambiarFecha(hoyStr)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                esHoy
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <IconSparkles className="w-3.5 h-3.5" /> Hoy
            </button>
            <button
              onClick={() => moverPeriodo(1)}
              className="p-1.5 hover:bg-white rounded-lg text-slate-600 hover:text-slate-900 transition"
              title={vista === 'semana' ? 'Semana siguiente' : 'Día siguiente'}
            >
              <IconChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Selector de Fecha Estilizado */}
          <div className="relative" ref={selectorRef}>
            <button
              type="button"
              onClick={() => setCalendarioAbierto((v) => !v)}
              className="flex items-center gap-2 bg-slate-50 hover:bg-white border border-slate-200 hover:border-emerald-500 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 transition shadow-2xs"
            >
              <IconCalendar className="w-4 h-4 text-emerald-600" />
              <span className="capitalize">
                {vista === 'semana' ? rangoSemanaTexto : formatearFechaCorta(fechaSeleccionada)}
              </span>
              <IconChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${calendarioAbierto ? 'rotate-180' : ''}`} />
            </button>

            {calendarioAbierto && (
              <div className="absolute left-0 top-full mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-3.5 z-40">
                <div className="flex items-center justify-between mb-3">
                  <button
                    type="button"
                    onClick={() => setMesVista(new Date(mesVista.getFullYear(), mesVista.getMonth() - 1, 1))}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                  >
                    <IconChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold text-slate-900">
                    {MESES_ES[mesVista.getMonth()]} {mesVista.getFullYear()}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMesVista(new Date(mesVista.getFullYear(), mesVista.getMonth() + 1, 1))}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                  >
                    <IconChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 mb-1.5">
                  {DIAS_CORTO.map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {generarCeldasMes().map((celda, idx) => {
                    if (!celda) return <span key={idx} />;
                    const esSel = celda.fechaStr === fechaSeleccionada;
                    const esDiaHoy = celda.fechaStr === hoyStr;
                    return (
                      <button
                        key={celda.fechaStr}
                        type="button"
                        onClick={() => {
                          onCambiarFecha(celda.fechaStr);
                          setCalendarioAbierto(false);
                        }}
                        className={`h-8 rounded-lg text-xs font-semibold transition ${
                          esSel
                            ? 'bg-emerald-600 text-white font-bold shadow-xs'
                            : esDiaHoy
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {celda.dia}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Filtro por escenario en vista Semana */}
          {vista === 'semana' && (
            <select
              value={canchaFiltroSemana}
              onChange={(e) => setCanchaFiltroSemana(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-emerald-600"
            >
              <option value="TODAS">🏟️ Todas las canchas</option>
              {canchas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          )}

          {/* Botón Bloquear Horario */}
          {onAbrirBloqueo && (
            <button
              type="button"
              onClick={onAbrirBloqueo}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition shadow-2xs"
              title="Bloquear una franja por mantenimiento o torneo"
            >
              <IconBan className="w-3.5 h-3.5 text-amber-700" />
              <span>Bloquear Horario</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden xl:flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Confirmada
            </span>
            <span className="flex items-center gap-1.5 text-slate-700 font-medium ml-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Anticipo Pendiente
            </span>
          </div>

          <span className="text-xs font-bold capitalize text-slate-800 bg-slate-100 px-3.5 py-1.5 rounded-xl border border-slate-200">
            {vista === 'semana' ? `Semana: ${rangoSemanaTexto}` : formatearFecha(fechaSeleccionada)}
          </span>
        </div>
      </div>

      {/* VISTA 1: POR DÍA (Canchas en columnas) */}
      {vista === 'dia' ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="p-3 w-20 text-center font-bold border-r border-slate-200 bg-slate-100/70">
                  Horario
                </th>
                {canchas.map((c) => {
                  const sportStyle = getDeporteColor(c.deporte);
                  return (
                    <th key={c.id} className="p-3 font-semibold border-r border-slate-200 last:border-r-0 min-w-[240px]">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-slate-900 text-sm font-bold block">{c.nombre}</span>
                          <span className="text-slate-500 text-[11px] font-normal">
                            ${(c.precio_estandar / 1000).toFixed(0)}k normal • ${(c.precio_pico / 1000).toFixed(0)}k pico
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${sportStyle.bg} ${sportStyle.text} ${sportStyle.border}`}>
                          {sportStyle.badge}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {horas.map((slot) => (
                <tr key={slot.inicio} className="hover:bg-slate-50/70 transition-colors">
                  <td className="p-2.5 text-center border-r border-slate-200 text-xs font-mono font-bold text-slate-600 bg-slate-50 select-none">
                    {slot.inicio}
                  </td>

                  {canchas.map((cancha) => {
                    const reserva = reservas.find((r) => {
                      if (r.cancha_id !== cancha.id || r.estado === 'cancelada') return false;
                      const rFecha = r.fecha_inicio.split('T')[0];
                      if (rFecha !== fechaSeleccionada) return false;
                      const rHoraIni = r.fecha_inicio.split('T')[1]?.slice(0, 5) || '';
                      const rHoraFin = r.fecha_fin.split('T')[1]?.slice(0, 5) || '';
                      return rHoraIni <= slot.inicio && slot.inicio < rHoraFin;
                    });

                    if (reserva) {
                      const esConfirmada = reserva.estado === 'confirmada' || reserva.estado === 'completada';
                      const esPendiente = reserva.estado === 'pendiente_pago';
                      const esBloqueo = reserva.estado === 'bloqueada';
                      const tieneAlerta = reserva.notas?.includes('ALERTA FRAUDE');

                      return (
                        <td
                          key={cancha.id}
                          onClick={() => onSeleccionarTurno(cancha, slot.inicio, slot.fin, reserva)}
                          className="p-1.5 border-r border-slate-200 last:border-r-0 cursor-pointer"
                        >
                          <div
                            className={`p-2.5 rounded-xl border text-xs transition duration-150 relative overflow-hidden shadow-sm ${
                              esConfirmada
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100/70'
                                : esPendiente
                                ? tieneAlerta
                                  ? 'bg-rose-50 border-rose-300 text-rose-950 hover:bg-rose-100/70'
                                  : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100/70'
                                : 'diagonal-stripes border-slate-300 text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold mb-1">
                              <span className="flex items-center gap-1.5 text-[11px]">
                                {esConfirmada && <IconCheck className="w-4 h-4 text-emerald-600 stroke-[2.5]" />}
                                {esPendiente && (
                                  <IconClock className={`w-4 h-4 ${tieneAlerta ? 'text-rose-600' : 'text-amber-600'} stroke-[2.5]`} />
                                )}
                                {esBloqueo && <IconBan className="w-4 h-4 text-slate-500 stroke-[2.5]" />}

                                <span className={tieneAlerta ? 'text-rose-800 font-black' : esConfirmada ? 'text-emerald-900 font-bold' : esPendiente ? 'text-amber-900 font-bold' : 'text-slate-700 font-bold'}>
                                  {esConfirmada
                                    ? 'CONFIRMADA'
                                    : esPendiente
                                    ? tieneAlerta
                                      ? 'ALERTA IA (REVISAR)'
                                      : 'ANTICIPO PENDIENTE'
                                    : 'BLOQUEADA'}
                                </span>
                              </span>
                              <span className="font-mono text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
                                {esBloqueo ? 'CERRADA' : `$${(reserva.valor_total / 1000).toFixed(0)}k`}
                              </span>
                            </div>

                            <div className="space-y-0.5 text-[11px]">
                              <p className="flex items-center gap-1 font-semibold text-slate-900 truncate">
                                <IconUser className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">
                                  {esBloqueo
                                    ? reserva.notas || 'Mantenimiento / Evento'
                                    : reserva.clientes?.nombre || 'Reserva Directa'}
                                </span>
                              </p>
                              {!esBloqueo && reserva.clientes?.telefono_wa && (
                                <p className="flex items-center gap-1 text-slate-600 text-[10px] font-mono">
                                  <IconPhone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>{reserva.clientes.telefono_wa}</span>
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={cancha.id}
                        onClick={() => onSeleccionarTurno(cancha, slot.inicio, slot.fin)}
                        className="p-1.5 border-r border-slate-200 last:border-r-0 cursor-pointer group"
                      >
                        <div className="h-full min-h-[58px] rounded-xl border border-dashed border-slate-200 group-hover:border-emerald-500 group-hover:bg-emerald-50/40 transition flex items-center justify-center">
                          <span className="text-xs text-slate-400 group-hover:text-emerald-700 font-medium transition flex items-center gap-1">
                            + Libre
                          </span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* VISTA 2: POR SEMANA (Lunes a Domingo en columnas) */
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="p-3 w-20 text-center font-bold border-r border-slate-200 bg-slate-100/70">
                  Hora
                </th>
                {diasSemana.map((d) => (
                  <th
                    key={d.fechaStr}
                    onClick={() => {
                      onCambiarFecha(d.fechaStr);
                      setVista('dia');
                    }}
                    className={`p-2.5 text-center border-r border-slate-200 last:border-r-0 min-w-[140px] cursor-pointer hover:bg-emerald-50/50 transition ${
                      d.esHoy ? 'bg-emerald-50/70' : ''
                    }`}
                    title="Clic para abrir este día en detalle"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      {d.etiqueta}
                    </span>
                    <span
                      className={`inline-flex items-center justify-center mt-0.5 px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                        d.esHoy
                          ? 'bg-emerald-600 text-white'
                          : d.esSeleccionado
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-800'
                      }`}
                    >
                      {d.diaNum} {d.mesCorto}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {horas.map((slot) => (
                <tr key={slot.inicio} className="hover:bg-slate-50/50 transition-colors">
                  <td className="p-2 text-center border-r border-slate-200 text-xs font-mono font-bold text-slate-600 bg-slate-50 select-none">
                    {slot.inicio}
                  </td>

                  {diasSemana.map((dia) => {
                    const reservasCelda = reservas.filter((r) => {
                      if (r.estado === 'cancelada') return false;
                      if (canchaFiltroSemana !== 'TODAS' && r.cancha_id !== canchaFiltroSemana) return false;
                      const rFecha = r.fecha_inicio.split('T')[0];
                      if (rFecha !== dia.fechaStr) return false;
                      const rHoraIni = r.fecha_inicio.split('T')[1]?.slice(0, 5) || '';
                      const rHoraFin = r.fecha_fin.split('T')[1]?.slice(0, 5) || '';
                      return rHoraIni <= slot.inicio && slot.inicio < rHoraFin;
                    });

                    const canchaBase =
                      canchas.find((c) => c.id === canchaFiltroSemana) || canchas[0];

                    return (
                      <td
                        key={dia.fechaStr}
                        className={`p-1 border-r border-slate-200 last:border-r-0 align-top ${
                          dia.esHoy ? 'bg-emerald-50/20' : ''
                        }`}
                      >
                        {reservasCelda.length > 0 ? (
                          <div className="space-y-1">
                            {reservasCelda.map((res) => {
                              const canchaRes = canchas.find((c) => c.id === res.cancha_id) || canchaBase;
                              const esConf = res.estado === 'confirmada' || res.estado === 'completada';
                              const esBloq = res.estado === 'bloqueada';
                              return (
                                <button
                                  key={res.id}
                                  type="button"
                                  onClick={() => {
                                    onCambiarFecha(dia.fechaStr);
                                    if (canchaRes) onSeleccionarTurno(canchaRes, slot.inicio, slot.fin, res);
                                  }}
                                  className={`w-full text-left px-2 py-1.5 rounded-lg border text-[10px] leading-tight transition shadow-2xs ${
                                    esBloq
                                      ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                                      : esConf
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100'
                                      : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                                  }`}
                                >
                                  <span className="font-bold block truncate">
                                    {esBloq ? '🚫 Bloqueada' : res.clientes?.nombre || 'Reserva'}
                                  </span>
                                  <span className="text-[9px] opacity-75 block truncate">
                                    {canchaRes?.nombre}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onCambiarFecha(dia.fechaStr);
                              if (canchaBase) onSeleccionarTurno(canchaBase, slot.inicio, slot.fin);
                            }}
                            className="w-full min-h-[42px] rounded-lg border border-dashed border-transparent hover:border-emerald-400 hover:bg-emerald-50/40 text-[10px] text-transparent hover:text-emerald-700 font-semibold transition flex items-center justify-center"
                          >
                            + Agendar
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
