import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
} from 'recharts';
import { Cancha, Reserva } from '../types.ts';
import {
  IconChartBar,
  IconTrendingUp,
  IconClock,
  IconFlame,
  IconBolt,
  IconShieldCheck,
  IconCircleCheck,
  IconChartPie,
  IconCalendarStats,
} from '@tabler/icons-react';

interface Props {
  canchas: Cancha[];
  reservas: Reserva[];
  nombreComplejo: string;
  periodo?: 'hoy' | 'semana' | 'mes';
  onPeriodoChange?: (p: 'hoy' | 'semana' | 'mes') => void;
}

const formatPesos = (v: number) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(v || 0);

const formatCorto = (v: number) => {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${Math.round(v / 1_000)}k`;
  return `$${v}`;
};

export const AnalyticsCharts: React.FC<Props> = ({
  canchas,
  reservas,
  nombreComplejo,
  periodo: periodoProp,
  onPeriodoChange,
}) => {
  const [periodoLocal, setPeriodoLocal] = useState<'hoy' | 'semana' | 'mes'>('semana');
  const periodo = periodoProp || periodoLocal;
  const setPeriodo = (p: 'hoy' | 'semana' | 'mes') => {
    setPeriodoLocal(p);
    if (onPeriodoChange) onPeriodoChange(p);
  };

  const {
    reservasFiltradas,
    ocupacionPorHora,
    rendimientoCanchas,
    distribucionEstados,
    demandaPorDia,
    tasaOcupacionGlobal,
    tasaConfirmacion,
    horaPicoTop,
    diaPicoTop,
  } = useMemo(() => {
    const ahora = new Date();
    const ahoraCol = new Date(ahora.toLocaleString('en-US', { timeZone: 'America/Bogota' }));
    const anio = ahoraCol.getFullYear();
    const mes = ahoraCol.getMonth();

    const toStr = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    let inicioStr = '';
    let finStr = '';

    if (periodo === 'hoy') {
      const hoy = toStr(ahoraCol);
      inicioStr = hoy;
      finStr = hoy;
    } else if (periodo === 'semana') {
      const diaSemana = ahoraCol.getDay();
      const diffLunes = diaSemana === 0 ? -6 : 1 - diaSemana;
      const lunes = new Date(ahoraCol);
      lunes.setDate(ahoraCol.getDate() + diffLunes);
      const domingo = new Date(lunes);
      domingo.setDate(lunes.getDate() + 6);
      inicioStr = toStr(lunes);
      finStr = toStr(domingo);
    } else {
      inicioStr = toStr(new Date(anio, mes, 1));
      finStr = toStr(new Date(anio, mes + 1, 0));
    }

    const filtradas = reservas.filter((r) => {
      const fecha = r.fecha_inicio.split('T')[0];
      return fecha >= inicioStr && fecha <= finStr;
    });

    const franjas = [
      { hora: '07:00', etiqueta: '7am', esPico: false },
      { hora: '08:00', etiqueta: '8am', esPico: false },
      { hora: '09:00', etiqueta: '9am', esPico: false },
      { hora: '10:00', etiqueta: '10am', esPico: false },
      { hora: '11:00', etiqueta: '11am', esPico: false },
      { hora: '12:00', etiqueta: '12pm', esPico: false },
      { hora: '13:00', etiqueta: '1pm', esPico: false },
      { hora: '14:00', etiqueta: '2pm', esPico: false },
      { hora: '15:00', etiqueta: '3pm', esPico: false },
      { hora: '16:00', etiqueta: '4pm', esPico: false },
      { hora: '17:00', etiqueta: '5pm', esPico: false },
      { hora: '18:00', etiqueta: '6pm', esPico: true },
      { hora: '19:00', etiqueta: '7pm', esPico: true },
      { hora: '20:00', etiqueta: '8pm', esPico: true },
      { hora: '21:00', etiqueta: '9pm', esPico: true },
      { hora: '22:00', etiqueta: '10pm', esPico: true },
    ];

    const factorDias = periodo === 'hoy' ? 1 : periodo === 'semana' ? 7 : 30;
    const capacidadPorHora = Math.max((canchas.length || 1) * factorDias, 1);

    const porHora = franjas.map((f) => {
      const enHora = filtradas.filter((r) => {
        if (r.estado === 'cancelada' || r.estado === 'bloqueada') return false;
        const hIni = r.fecha_inicio.split('T')[1]?.slice(0, 5);
        return hIni === f.hora;
      });
      const ingresosHora = enHora.reduce((s, r) => s + Number(r.valor_total || 0), 0);
      const ocupacionPct = Math.min(100, Math.round((enHora.length / capacidadPorHora) * 100));

      return {
        ...f,
        turnos: enHora.length,
        ingresos: ingresosHora,
        ocupacion: ocupacionPct,
      };
    });

    const horaTop = [...porHora].sort((a, b) => b.turnos - a.turnos)[0];

    const porCancha = canchas
      .map((c) => {
        const resCancha = filtradas.filter(
          (r) => r.cancha_id === c.id && r.estado !== 'cancelada' && r.estado !== 'bloqueada'
        );
        const confirmadas = resCancha.filter(
          (r) => r.estado === 'confirmada' || r.estado === 'completada'
        );
        const ingresosCancha = confirmadas.reduce((sum, r) => sum + Number(r.valor_total || 0), 0);
        const anticiposCancha = confirmadas.reduce(
          (sum, r) => sum + Number(r.valor_anticipo_requerido || 0),
          0
        );

        return {
          id: c.id,
          nombreCorto: c.nombre.length > 20 ? `${c.nombre.slice(0, 18)}…` : c.nombre,
          nombre: c.nombre,
          turnos: resCancha.length,
          ingresos: ingresosCancha,
          anticipos: anticiposCancha,
        };
      })
      .sort((a, b) => b.ingresos - a.ingresos);

    const cntConfirmadas = filtradas.filter(
      (r) => r.estado === 'confirmada' || r.estado === 'completada'
    ).length;
    const cntPendientes = filtradas.filter((r) => r.estado === 'pendiente_pago').length;
    const cntBloqueadas = filtradas.filter((r) => r.estado === 'bloqueada').length;
    const cntCanceladas = filtradas.filter((r) => r.estado === 'cancelada').length;

    const estados = [
      { name: 'Confirmadas', value: cntConfirmadas, color: '#10b981' },
      { name: 'Anticipo Pendiente', value: cntPendientes, color: '#f59e0b' },
      { name: 'Bloqueadas', value: cntBloqueadas, color: '#64748b' },
      { name: 'Canceladas', value: cntCanceladas, color: '#f43f5e' },
    ].filter((e) => e.value > 0);

    const diasOrden = [
      { idx: 1, dia: 'Lun' },
      { idx: 2, dia: 'Mar' },
      { idx: 3, dia: 'Mié' },
      { idx: 4, dia: 'Jue' },
      { idx: 5, dia: 'Vie' },
      { idx: 6, dia: 'Sáb' },
      { idx: 0, dia: 'Dom' },
    ];

    const porDia = diasOrden.map(({ idx, dia }) => {
      const delDia = filtradas.filter((r) => {
        if (r.estado === 'cancelada' || r.estado === 'bloqueada') return false;
        const f = r.fecha_inicio.split('T')[0];
        const dObj = new Date(`${f}T12:00:00`);
        return dObj.getDay() === idx;
      });
      return {
        dia,
        reservas: delDia.length,
        ingresos: delDia.reduce((s, r) => s + Number(r.valor_total || 0), 0),
      };
    });

    const maxDia = Math.max(...porDia.map((d) => d.reservas), 0);
    const diaTop = porDia.find((d) => d.reservas === maxDia && maxDia > 0)?.dia || 'Sáb';

    const capacidadTotal = Math.max((canchas.length || 1) * 16 * factorDias, 1);
    const ocupacionGlobal = Math.min(100, Math.round((cntConfirmadas / capacidadTotal) * 100));
    const pctConf =
      filtradas.length > 0 ? Math.round((cntConfirmadas / filtradas.length) * 100) : 0;

    return {
      reservasFiltradas: filtradas,
      ocupacionPorHora: porHora,
      rendimientoCanchas: porCancha,
      distribucionEstados: estados,
      demandaPorDia: porDia,
      tasaOcupacionGlobal: ocupacionGlobal,
      tasaConfirmacion: pctConf,
      horaPicoTop: horaTop,
      diaPicoTop: diaTop,
    };
  }, [canchas, reservas, periodo]);

  return (
    <div className="mb-6 space-y-5">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-xs">
            <IconChartBar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Analítica Avanzada & Rendimiento</span>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {nombreComplejo}
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Curva de demanda horaria, distribución de reservas e ingresos por escenario
            </p>
          </div>
        </div>

        {/* Selector de período */}
        <div className="flex items-center bg-slate-100 border border-slate-200 rounded-xl p-1 text-xs">
          {(['hoy', 'semana', 'mes'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriodo(p)}
              className={`px-3.5 py-1.5 rounded-lg font-semibold transition ${
                periodo === p
                  ? 'bg-white text-emerald-800 shadow-sm font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p === 'hoy' ? 'Hoy' : p === 'semana' ? 'Esta Semana' : 'Este Mes'}
            </button>
          ))}
        </div>
      </div>

      {/* Fila 1 de Gráficas: Curva Área (8 cols) + Donut Estados (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Gráfica 1: AreaChart Demanda Horaria */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
                Flujo de Reservas por Franja
              </span>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
                <IconClock className="w-4 h-4 text-emerald-600" />
                <span>Curva de Demanda Horaria (7am – 10pm)</span>
              </h4>
            </div>
            <div className="flex items-center gap-2">
              {horaPicoTop && horaPicoTop.turnos > 0 && (
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Top: {horaPicoTop.hora} ({horaPicoTop.turnos} turnos)
                </span>
              )}
              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 flex items-center gap-1">
                <IconFlame className="w-3 h-3 text-amber-600" /> Franja Pico 6pm–10pm
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ocupacionPorHora} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradienteDemanda" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <ReferenceArea x1="6pm" x2="10pm" fill="#fef3c7" fillOpacity={0.45} />
                <XAxis
                  dataKey="etiqueta"
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div className="bg-slate-900 text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1">
                        <p className="font-bold text-emerald-400 flex items-center justify-between gap-4">
                          <span>{item.hora} hs</span>
                          {item.esPico && <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded">Hora Pico</span>}
                        </p>
                        <p>Turnos agendados: <strong>{item.turnos}</strong></p>
                        <p>Ocupación franja: <strong>{item.ocupacion}%</strong></p>
                        <p className="text-emerald-300 font-mono font-bold">{formatPesos(item.ingresos)}</p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="turnos"
                  stroke="#059669"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#gradienteDemanda)"
                  activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Gráfica 2: PieChart Donut Distribución de Estados */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.05 }}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block">
                Salud Operativa
              </span>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
                <IconChartPie className="w-4 h-4 text-indigo-600" />
                <span>Estado de Reservas</span>
              </h4>
            </div>
            <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200">
              {reservasFiltradas.length} total
            </span>
          </div>

          {distribucionEstados.length > 0 ? (
            <>
              <div className="h-48 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribucionEstados}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
                    >
                      {distribucionEstados.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: any, name: any) => [`${value} turnos`, String(name)]}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '12px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#fff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-extrabold text-slate-900">{tasaConfirmacion}%</span>
                  <span className="text-[10px] font-bold uppercase text-slate-400">Efectivas</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                {distribucionEstados.map((e) => (
                  <div key={e.name} className="flex items-center justify-between text-xs bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100">
                    <span className="flex items-center gap-1.5 text-slate-700 font-medium truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: e.color }} />
                      <span className="truncate">{e.name}</span>
                    </span>
                    <strong className="font-mono text-slate-900 ml-1">{e.value}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-slate-400">
              <IconChartPie className="w-10 h-10 mb-2 opacity-40" />
              <p className="text-xs font-semibold text-slate-500">Sin reservas en este período</p>
              <p className="text-[11px]">Cambia a "Esta Semana" o "Este Mes" para ver datos.</p>
            </div>
          )}
        </motion.div>
      </div>

      {/* Fila 2 de Gráficas: Ingresos por Cancha (6 cols) + Tendencia Días de la Semana (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Gráfica 3: BarChart Ingresos por Escenario */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.1 }}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
                Rentabilidad Comparativa
              </span>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
                <IconTrendingUp className="w-4 h-4 text-emerald-600" />
                <span>Ingresos por Escenario / Recurso</span>
              </h4>
            </div>
            <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              {tasaOcupacionGlobal}% Ocupación
            </span>
          </div>

          {rendimientoCanchas.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rendimientoCanchas}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="gradienteBarraCancha" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#059669" />
                      <stop offset="100%" stopColor="#14b8a6" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatCorto(Number(v))}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="nombreCorto"
                    width={125}
                    tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1">
                          <p className="font-bold text-emerald-400">{item.nombre}</p>
                          <p>Ingresos: <strong className="font-mono">{formatPesos(item.ingresos)}</strong></p>
                          <p>Anticipos: <strong className="font-mono text-sky-300">{formatPesos(item.anticipos)}</strong></p>
                          <p>Turnos: <strong>{item.turnos}</strong></p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="ingresos"
                    fill="url(#gradienteBarraCancha)"
                    radius={[0, 8, 8, 0]}
                    barSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-500 text-center py-12">
              No hay escenarios registrados en este complejo.
            </p>
          )}
        </motion.div>

        {/* Gráfica 4: BarChart Demanda por Día de la Semana */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.15 }}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-600 block">
                Estacionalidad Semanal
              </span>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mt-0.5">
                <IconCalendarStats className="w-4 h-4 text-sky-600" />
                <span>Reservas por Día de la Semana</span>
              </h4>
            </div>
            <span className="text-[10px] font-bold text-sky-800 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200">
              Día fuerte: {diaPicoTop}
            </span>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={demandaPorDia} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradienteDia" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="dia"
                  tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f1f5f9' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div className="bg-slate-900 text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-700 text-xs space-y-1">
                        <p className="font-bold text-sky-400">{item.dia}</p>
                        <p>Turnos reservados: <strong>{item.reservas}</strong></p>
                        <p className="font-mono text-emerald-300">{formatPesos(item.ingresos)}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="reservas" fill="url(#gradienteDia)" radius={[8, 8, 0, 0]} barSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {/* KPIs de Eficiencia Operativa */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <IconCircleCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Control Anti-Inasistencias
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-sm font-bold text-slate-900 font-mono">Anticipo + Recordatorio</span>
              <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                Activo
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
            <IconBolt className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Velocidad de Reserva Bot QR
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-sm font-bold text-slate-900 font-mono">&lt; 45 segundos</span>
              <span className="text-[9px] bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded font-bold">
                Automatizado
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
            <IconShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              Auditoría Anti-Fraude IA
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-sm font-bold text-slate-900 font-mono">Gemini Vision</span>
              <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold">
                Nequi/Davi
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
