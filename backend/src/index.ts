import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import { supabase } from './config/supabase.js';
import { WhatsAppFlow, BotResponse } from './bot/whatsappFlow.js';
import { ReminderService } from './services/reminderService.js';
import { BookingService } from './services/bookingService.js';
import { AIReceptionistService } from './services/aiReceptionistService.js';
import { BaileysService } from './services/baileysService.js';
import { BotExclusionsService } from './services/botExclusionsService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ==============================================================================
// 1. HEALTH CHECK & ESTADO DE CONEXIÓN
// ==============================================================================
app.get('/', (req: Request, res: Response) => {
  res.json({
    status: 'online',
    servicio: 'SIRED - Ecosistema Multi-empresa de Reservas Deportivas & WhatsApp Bot',
    base_de_datos: 'Supabase PostgreSQL Conectada',
    modelo: 'Modelo A (Cada complejo con su propio WhatsApp oficial)',
    version: '2.0.0',
    webhook_url: '/webhook',
    simulador_bot: '/api/bot/simulate',
    cron_recordatorios: '/api/cron/recordatorios',
  });
});

// ==============================================================================
// 2. WHATSAPP CLOUD API - WEBHOOK (META MULTI-EMPRESA)
// ==============================================================================

app.get('/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'token_secreto_para_webhook_12345';

  if (mode && token) {
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('✅ Webhook de WhatsApp verificado con éxito');
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  } else {
    res.sendStatus(400);
  }
});

app.post('/webhook', async (req: Request, res: Response) => {
  try {
    const body = req.body;

    if (body.object) {
      if (
        body.entry &&
        body.entry[0].changes &&
        body.entry[0].changes[0].value.messages &&
        body.entry[0].changes[0].value.messages[0]
      ) {
        const value = body.entry[0].changes[0].value;
        const messageObj = value.messages[0];
        const contactObj = value.contacts?.[0];

        // 1. Identificar el número de teléfono del establecimiento que recibió el mensaje (Modelo A)
        const phoneId = value.metadata?.phone_number_id;
        const displayPhone = value.metadata?.display_phone_number;

        // Buscar a qué empresa le pertenece este número de WhatsApp
        const complejo = await BookingService.getComplejoByPhone(phoneId, displayPhone);

        const telefonoCliente = messageObj.from;
        let texto = messageObj.text?.body || '';
        const nombrePush = contactObj?.profile?.name;

        // Soporte para respuestas interactivas de WhatsApp (Menú desplegable / Botones)
        if (messageObj.type === 'interactive' && messageObj.interactive) {
          if (messageObj.interactive.type === 'list_reply' && messageObj.interactive.list_reply) {
            texto = messageObj.interactive.list_reply.id || messageObj.interactive.list_reply.title || '';
          } else if (messageObj.interactive.type === 'button_reply' && messageObj.interactive.button_reply) {
            texto = messageObj.interactive.button_reply.id || messageObj.interactive.button_reply.title || '';
          }
        }

        let mediaId: string | undefined;
        let mediaType: string | undefined;

        if (messageObj.type === 'image') {
          mediaId = messageObj.image?.id;
          mediaType = messageObj.image?.mime_type;
          texto = messageObj.image?.caption || 'comprobante_imagen';
        }

        // 2. Procesar con las canchas, tarifas, Nequi y comprobantes de ESE complejo
        const respuestaBot = await WhatsAppFlow.procesarMensaje(
          telefonoCliente,
          texto,
          nombrePush,
          complejo,
          mediaId,
          mediaType
        );

        // 3. Responder al cliente usando el token y número de ese complejo (con menú desplegable si aplica)
        await enviarMensajeWhatsApp(telefonoCliente, respuestaBot, complejo.whatsapp_token, phoneId);
      }
      res.sendStatus(200);
    } else {
      res.sendStatus(404);
    }
  } catch (error) {
    console.error('Error procesando webhook multi-tenant:', error);
    res.sendStatus(500);
  }
});

async function enviarMensajeWhatsApp(
  to: string,
  message: string | BotResponse,
  customToken?: string,
  customPhoneId?: string
) {
  let cleanTo = String(to).replace(/\D/g, '');
  if (cleanTo.length === 10 && cleanTo.startsWith('3')) {
    cleanTo = `57${cleanTo}`;
  }

  // 1. Intentar envío vía Baileys QR si el bot está conectado
  try {
    const enviadoPorBaileys = await BaileysService.enviarMensajeDirecto(cleanTo, message);
    if (enviadoPorBaileys) {
      console.log(`✅ [BAILEYS ENVIADO EXITOSAMENTE a ${cleanTo}]`);
      return;
    }
  } catch (baileysErr) {
    console.warn('[WhatsApp] Fallback a Meta API tras error en Baileys:', baileysErr);
  }

  const token = customToken || process.env.WHATSAPP_TOKEN;
  const phoneId = customPhoneId || process.env.WHATSAPP_PHONE_NUMBER_ID;

  let payload: any;
  if (typeof message === 'object' && message.interactive) {
    const sanitizedSections = (message.interactive.action?.sections || []).map((sec: any) => ({
      title: (sec.title || 'Opciones').slice(0, 24),
      rows: (sec.rows || []).map((row: any) => ({
        id: String(row.id || '').slice(0, 200),
        title: String(row.title || '').slice(0, 24),
        ...(row.description ? { description: String(row.description).slice(0, 72) } : {}),
      })),
    }));

    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'interactive',
      interactive: {
        type: message.interactive.type,
        ...(message.interactive.header ? { header: { type: 'text', text: message.interactive.header.slice(0, 60) } } : {}),
        body: { text: message.interactive.body.slice(0, 1024) },
        ...(message.interactive.footer ? { footer: { text: message.interactive.footer.slice(0, 60) } } : {}),
        action: {
          button: (message.interactive.action?.button || 'Elegir').slice(0, 20),
          sections: sanitizedSections,
        },
      },
    };
  } else {
    const textBody = typeof message === 'string' ? message : message.texto;
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'text',
      text: { body: textBody },
    };
  }

  if (!token || !phoneId) {
    console.log(`[WHATSAPP MENSAJE a ${cleanTo}]:`, JSON.stringify(payload, null, 2));
    return;
  }

  try {
    const res = await axios.post(
      `https://graph.facebook.com/v21.0/${phoneId}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );
    console.log(`✅ [WHATSAPP ENVIADO EXITOSAMENTE a ${cleanTo}]: ID ${res.data?.messages?.[0]?.id}`);
  } catch (err: any) {
    console.error(`❌ [ERROR WHATSAPP a ${cleanTo}]:`, err.response?.data || err.message);
    if (typeof message === 'object' && message.interactive) {
      try {
        console.log(`[WHATSAPP FALLBACK]: Enviando mensaje en texto plano a ${cleanTo}`);
        const fallbackRes = await axios.post(
          `https://graph.facebook.com/v21.0/${phoneId}/messages`,
          {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: cleanTo,
            type: 'text',
            text: { body: message.texto },
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
          }
        );
        console.log(`✅ [WHATSAPP FALLBACK ENVIADO a ${cleanTo}]: ID ${fallbackRes.data?.messages?.[0]?.id}`);
      } catch (fallbackErr: any) {
        console.error('Error en fallback de texto WhatsApp:', fallbackErr.response?.data || fallbackErr.message);
      }
    }
  }
}

// ==============================================================================
// 2B. WHATSAPP QR (BAILEYS) & EXCLUSIONES DEL BOT
// ==============================================================================

app.get('/api/baileys/status', (req: Request, res: Response) => {
  const estado = BaileysService.getEstado();
  res.json({
    ...estado,
    proveedor: 'baileys',
  });
});

app.post('/api/baileys/relink', async (req: Request, res: Response) => {
  try {
    await BaileysService.desvincularYReiniciar();
    res.json({ ok: true, mensaje: 'Sesión desvinculada. Generando nuevo código QR.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/baileys/reconnect', async (req: Request, res: Response) => {
  try {
    await BaileysService.reconectarSuave();
    res.json({ ok: true, mensaje: 'Reconexión de WhatsApp iniciada.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get(['/qr', '/api/baileys/qr'], (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SIRED · Vincular WhatsApp QR</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 28px; max-width: 400px; width: 100%; text-align: center; box-shadow: 0 20px 40px -15px rgba(15,23,42,0.12); }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; margin-bottom: 12px; }
    .wait { background: #fef3c7; color: #92400e; }
    .ok { background: #d1fae5; color: #065f46; }
    .qr-box { border: 2px dashed #10b981; border-radius: 18px; padding: 14px; background: #f8fafc; margin: 16px 0; }
    .qr-box img { width: 240px; height: 240px; border-radius: 10px; background: #fff; padding: 6px; }
    p { font-size: 13px; color: #475569; line-height: 1.5; }
    button { background: #059669; color: #fff; border: none; padding: 10px 16px; border-radius: 12px; font-weight: 700; cursor: pointer; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin:0 0 6px;">SIRED · Bot WhatsApp</h2>
    <div id="status" class="badge wait">Consultando...</div>
    <div id="content"><p>Cargando código QR...</p></div>
    <button onclick="relink()">Generar Nuevo QR</button>
  </div>
  <script>
    async function refresh() {
      try {
        const res = await fetch('/api/baileys/status?_t=' + Date.now());
        const data = await res.json();
        const st = document.getElementById('status');
        const ct = document.getElementById('content');
        if (data.status === 'CONECTADO') {
          st.className = 'badge ok';
          st.textContent = 'Conectado y Operativo';
          ct.innerHTML = '<p><strong>✅ Bot conectado exitosamente.</strong><br/>Número: ' + (data.usuarioConectado || 'Activo') + '</p>';
        } else if (data.status === 'ESPERANDO_QR' && data.qr) {
          st.className = 'badge wait';
          st.textContent = 'Esperando Escaneo';
          ct.innerHTML = '<div class="qr-box"><img src="https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=' + encodeURIComponent(data.qr) + '" alt="QR WhatsApp" /></div><p>Abre WhatsApp > Dispositivos vinculados > Vincular un dispositivo.</p>';
        } else {
          st.className = 'badge wait';
          st.textContent = data.status || 'Conectando...';
          ct.innerHTML = '<p>Generando nuevo QR, espera unos segundos...</p>';
        }
      } catch (e) {}
    }
    async function relink() {
      await fetch('/api/baileys/relink', { method: 'POST' });
      setTimeout(refresh, 1500);
    }
    refresh();
    setInterval(refresh, 3500);
  </script>
</body>
</html>`);
});

app.get('/api/bot/exclusiones', async (req: Request, res: Response) => {
  try {
    const exclusiones = await BotExclusionsService.getExclusiones();
    res.json(exclusiones);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/bot/exclusiones', async (req: Request, res: Response) => {
  try {
    const { telefono, nombre, motivo } = req.body;
    const item = await BotExclusionsService.agregarExclusion(telefono, nombre, motivo);
    res.status(201).json(item);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/bot/exclusiones/:telefono', async (req: Request, res: Response) => {
  try {
    const tel = Array.isArray(req.params.telefono) ? req.params.telefono[0] : req.params.telefono;
    await BotExclusionsService.eliminarExclusion(tel);
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==============================================================================
// 3. SIMULADOR CONVERSACIONAL DE WHATSAPP (SOPORTA SELECCIÓN DE EMPRESA)
// ==============================================================================
app.post('/api/bot/simulate', async (req: Request, res: Response) => {
  try {
    const { telefono = '573009999999', mensaje = 'HOLA', nombre = 'Jugador', complejo_id } = req.body;
    let complejo = null;

    if (complejo_id) {
      complejo = await BookingService.getComplejo(complejo_id);
    }
    if (!complejo) {
      const complejos = await BookingService.getComplejos();
      complejo = complejos[0];
    }

    const respuesta = await WhatsAppFlow.procesarMensaje(telefono, mensaje, nombre, complejo);
    res.json({
      complejo: complejo.nombre,
      remitente: telefono,
      mensaje_recibido: mensaje,
      respuesta_bot: typeof respuesta === 'string' ? respuesta : respuesta.texto,
      interactive: typeof respuesta === 'object' ? respuesta.interactive : undefined,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==============================================================================
// 4. GESTIÓN MULTI-TENANT DE EMPRESAS (COMPLEJOS)
// ==============================================================================

// Listar todos los complejos deportivos
app.get('/api/complejos', async (req: Request, res: Response) => {
  try {
    const complejos = await BookingService.getComplejos();
    res.json(complejos);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Registrar un nuevo complejo deportivo en la plataforma
app.post('/api/complejos', async (req: Request, res: Response) => {
  try {
    const nuevoComplejo = await BookingService.crearComplejo(req.body);
    res.status(201).json(nuevoComplejo);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Actualizar configuración de un complejo (WhatsApp Token, Phone ID, Nequi, etc.)
app.patch('/api/complejos/:id', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const { data, error } = await supabase
      .from('complejos')
      .update(req.body)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Consultar base de conocimiento / FAQ personalizada de un complejo
app.get('/api/complejos/:id/faq', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const complejo = await BookingService.getComplejo(id);
    if (!complejo) return res.status(404).json({ error: 'Complejo no encontrado' });
    const info = AIReceptionistService.getConocimientoComplejo(complejo);
    res.json(info);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Actualizar base de conocimiento / FAQ personalizada de un complejo
app.post('/api/complejos/:id/faq', async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    AIReceptionistService.guardarConocimientoComplejo(id, req.body);
    res.json({ success: true, message: 'Conocimiento del recepcionista virtual actualizado con éxito' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==============================================================================
// 5. ENDPOINTS REST POR COMPLEJO (CALENDARIO, RESERVAS, MÉTRICAS)
// ==============================================================================

// Lista de Canchas filtradas por complejo
app.get('/api/canchas', async (req: Request, res: Response) => {
  const { complejo_id } = req.query;
  try {
    const canchas = await BookingService.getCanchas(complejo_id as string | undefined);
    res.json(canchas);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Lista de Reservas para el Calendario (filtradas por complejo)
app.get('/api/reservas', async (req: Request, res: Response) => {
  const { desde, hasta, complejo_id } = req.query;

  let query = supabase
    .from('reservas')
    .select('*, canchas!inner(id, nombre, deporte, complejo_id), clientes(nombre, telefono_wa), pagos_anticipos(*)');

  if (complejo_id) {
    query = query.eq('canchas.complejo_id', complejo_id as string);
  }
  if (desde) query = query.gte('fecha_inicio', desde as string);
  if (hasta) query = query.lte('fecha_fin', hasta as string);

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Crear reserva manual desde el Visor Web
app.post('/api/reservas', async (req: Request, res: Response) => {
  try {
    const { cancha_id, fecha_inicio, fecha_fin, nombre, telefono } = req.body;
    if (!cancha_id || !fecha_inicio || !fecha_fin) {
      return res.status(400).json({ error: 'cancha_id, fecha_inicio y fecha_fin son obligatorios' });
    }

    const { data: cancha, error: errCancha } = await supabase
      .from('canchas')
      .select('*')
      .eq('id', cancha_id)
      .single();

    if (errCancha || !cancha) {
      return res.status(404).json({ error: 'Escenario no encontrado' });
    }

    let cleanPhone = String(telefono || '573000000000').replace(/\D/g, '');
    if (cleanPhone.length === 10 && cleanPhone.startsWith('3')) {
      cleanPhone = `57${cleanPhone}`;
    }

    const cliente = await BookingService.getOrCreateCliente(cleanPhone, nombre || 'Reserva Manual');

    const horaInicioNum = parseInt(String(fecha_inicio).split('T')[1]?.slice(0, 2) || '12', 10);
    const horasDuracion = Math.max(
      1,
      Math.round((new Date(fecha_fin).getTime() - new Date(fecha_inicio).getTime()) / (60 * 60 * 1000))
    );
    const tarifaHora = horaInicioNum >= 18 ? Number(cancha.precio_pico || 0) : Number(cancha.precio_estandar || 0);
    const valorTotal = tarifaHora * horasDuracion;

    const { data: reserva, error } = await supabase
      .from('reservas')
      .insert({
        cancha_id,
        cliente_id: cliente.id,
        fecha_inicio,
        fecha_fin,
        estado: 'confirmada',
        valor_total: valorTotal,
        valor_anticipo_requerido: 0,
        notas: `Reserva manual registrada en visor (${nombre || 'Cliente Directo'})`,
      })
      .select('*, canchas(*), clientes(*)')
      .single();

    if (error) {
      if (error.code === '23P01') {
        return res.status(409).json({ error: 'Ya existe una reserva o bloqueo en esa franja horaria.' });
      }
      throw error;
    }

    res.status(201).json(reserva);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Bloquear Franja Horaria (Mantenimiento, torneo, lluvia)
app.post('/api/bloqueos', async (req: Request, res: Response) => {
  try {
    const { cancha_id, complejo_id, fecha_inicio, fecha_fin, motivo } = req.body;
    const motivoFinal = motivo || 'Mantenimiento preventivo';

    let targetCanchasIds: string[] = [];
    if (cancha_id === 'TODAS' && complejo_id) {
      const canchas = await BookingService.getCanchas(complejo_id);
      targetCanchasIds = canchas.map((c) => c.id);
    } else if (cancha_id) {
      targetCanchasIds = [cancha_id];
    }

    if (targetCanchasIds.length === 0) {
      return res.status(400).json({ error: 'No se encontraron escenarios para bloquear' });
    }

    const bloqueosPayload = targetCanchasIds.map((id) => ({
      cancha_id: id,
      fecha_inicio,
      fecha_fin,
      motivo: motivoFinal,
    }));

    const { data, error } = await supabase
      .from('bloqueos_horario')
      .insert(bloqueosPayload)
      .select();

    if (error) throw error;

    // Reflejar inmediatamente el bloqueo en la tabla reservas para que aparezca en el calendario
    const reservasBloqueoPayload = targetCanchasIds.map((id) => ({
      cancha_id: id,
      fecha_inicio,
      fecha_fin,
      estado: 'bloqueada',
      valor_total: 0,
      valor_anticipo_requerido: 0,
      notas: motivoFinal,
    }));

    const { error: errReservaBloqueo } = await supabase
      .from('reservas')
      .insert(reservasBloqueoPayload);

    if (errReservaBloqueo) {
      if (errReservaBloqueo.code === '23P01') {
        return res.status(409).json({ error: 'Existe un turno o bloqueo previo en ese horario.' });
      }
      throw errReservaBloqueo;
    }

    res.status(201).json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Actualizar estado de una reserva
app.patch('/api/reservas/:id/estado', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { estado } = req.body;

  const { data, error } = await supabase
    .from('reservas')
    .update({ estado })
    .eq('id', id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// ==============================================================================
// OPCIÓN A: APROBACIÓN ASISTIDA DESDE EL VISOR WEB (CON NOTIFICACIÓN WHATSAPP)
// ==============================================================================

// 1. Aprobar Anticipo manualmente desde el Visor Web
app.patch('/api/reservas/:id/aprobar-anticipo', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { notas_admin } = req.body;

  try {
    const { data: reserva, error: errRes } = await supabase
      .from('reservas')
      .select('*, canchas!inner(*, complejos!inner(*)), clientes(*)')
      .eq('id', id)
      .single();

    if (errRes || !reserva) {
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }

    const { data: reservaActualizada, error: errUpd } = await supabase
      .from('reservas')
      .update({
        estado: 'confirmada',
        notas: notas_admin || 'Anticipo aprobado manualmente por administrador en Visor Web',
      })
      .eq('id', id)
      .select()
      .single();

    if (errUpd) throw errUpd;

    await supabase.from('pagos_anticipos').insert({
      reserva_id: id,
      metodo: 'nequi',
      monto: reserva.valor_anticipo_requerido,
      estado: 'aprobado',
      revisado_por: 'ADMIN_VISOR',
      notas_admin: notas_admin || 'Aprobado desde Visor Web',
    });

    const cliente = reserva.clientes as any;
    const cancha = reserva.canchas as any;
    const complejo = cancha?.complejos as any;

    if (cliente?.telefono_wa) {
      const fechaFmt = new Date(reserva.fecha_inicio).toLocaleDateString('es-CO', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
      });
      const horaInicio = new Date(reserva.fecha_inicio).toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      });
      const horaFin = new Date(reserva.fecha_fin).toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      });

      const saldoPendiente = (Number(reserva.valor_total) - Number(reserva.valor_anticipo_requerido)).toLocaleString('es-CO');

      const mensajeConfirmacion =
        `🎉 *¡ANTICIPO APROBADO CON ÉXITO!*\n\n` +
        `Hola *${cliente.nombre || 'Jugador'}*, tu comprobante de pago ha sido verificado y aprobado por la administración de *${complejo?.nombre || 'el club'}*.\n\n` +
        `🏟️ Cancha: *${cancha.nombre}*\n` +
        `📅 Fecha: *${fechaFmt}*\n` +
        `⏰ Horario: *${horaInicio} a ${horaFin}*\n` +
        `💵 Saldo a pagar en cancha: *$${saldoPendiente}*\n\n` +
        `✅ Tu reserva está 100% CONFIRMADA. Te enviaremos un recordatorio 2 horas antes de tu partido. ¡Nos vemos en la cancha! ⚽🎾`;

      await enviarMensajeWhatsApp(
        cliente.telefono_wa,
        mensajeConfirmacion,
        complejo?.whatsapp_token,
        complejo?.whatsapp_phone_number_id
      );
    }

    res.json({ success: true, reserva: reservaActualizada });
  } catch (error: any) {
    console.error('Error aprobando anticipo:', error);
    res.status(500).json({ error: error.message });
  }
});

// 2. Rechazar Comprobante de Anticipo desde el Visor Web
app.patch('/api/reservas/:id/rechazar-anticipo', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { motivo } = req.body;

  try {
    const { data: reserva, error: errRes } = await supabase
      .from('reservas')
      .select('*, canchas!inner(*, complejos!inner(*)), clientes(*)')
      .eq('id', id)
      .single();

    if (errRes || !reserva) {
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }

    const { data: reservaActualizada, error: errUpd } = await supabase
      .from('reservas')
      .update({
        estado: 'cancelada',
        notas: `Rechazado por admin: ${motivo || 'Comprobante no válido o pago no recibido'}`,
      })
      .eq('id', id)
      .select()
      .single();

    if (errUpd) throw errUpd;

    const cliente = reserva.clientes as any;
    const cancha = reserva.canchas as any;
    const complejo = cancha?.complejos as any;

    if (cliente?.telefono_wa) {
      const mensajeRechazo =
        `❌ *Comprobante no aprobado:*\n\n` +
        `Hola *${cliente.nombre || 'Jugador'}*, la administración de *${complejo?.nombre || 'el club'}* no pudo validar tu comprobante de pago (${motivo || 'pago no recibido en la cuenta bancaria'}).\n\n` +
        `El turno en *${cancha.nombre}* ha sido liberado. Si consideras que se trata de un error, por favor comunícate directamente con la recepción del club.`;

      await enviarMensajeWhatsApp(
        cliente.telefono_wa,
        mensajeRechazo,
        complejo?.whatsapp_token,
        complejo?.whatsapp_phone_number_id
      );
    }

    res.json({ success: true, reserva: reservaActualizada });
  } catch (error: any) {
    console.error('Error rechazando anticipo:', error);
    res.status(500).json({ error: error.message });
  }
});

// 3. Actualizar Estado de Pedido (Kanban Graniza2KL) con Notificación Automática WhatsApp
app.patch('/api/pedidos/:id/estado', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { nuevoEstado, notas } = req.body;

  try {
    const { data: reserva, error: errRes } = await supabase
      .from('reservas')
      .select('*, canchas!inner(*, complejos!inner(*)), clientes(*)')
      .eq('id', id)
      .single();

    if (errRes || !reserva) {
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    let estadoDb = reserva.estado;
    let tag = '';

    if (nuevoEstado === 'en_preparacion') {
      estadoDb = 'confirmada';
      tag = '[EN_PREPARACION]';
    } else if (nuevoEstado === 'en_camino' || nuevoEstado === 'en_domicilio') {
      estadoDb = 'confirmada';
      tag = '[EN_DOMICILIO]';
    } else if (nuevoEstado === 'entregado' || nuevoEstado === 'completada') {
      estadoDb = 'completada';
      tag = '[ENTREGADO]';
    } else if (nuevoEstado === 'nuevo' || nuevoEstado === 'pendiente_pago') {
      estadoDb = 'pendiente_pago';
      tag = '[ESPERANDO_PAGO]';
    }

    const notaBase = (notas || reserva.notas || '')
      .replace(/\[EN_PREPARACION\]|\[EN_DOMICILIO\]|\[ENTREGADO\]|\[ESPERANDO_PAGO\]/g, '')
      .trim();

    const notasFinales = `${notaBase} ${tag}`.trim();

    const { data: reservaActualizada, error: errUpd } = await supabase
      .from('reservas')
      .update({
        estado: estadoDb,
        notas: notasFinales,
      })
      .eq('id', id)
      .select('*, canchas!inner(*, complejos!inner(*)), clientes(*)')
      .single();

    if (errUpd) throw errUpd;

    // Extraer datos para la notificación al cliente por WhatsApp
    const cliente = reserva.clientes as any;
    const cancha = reserva.canchas as any;
    const complejo = cancha?.complejos as any;
    let mensajeEnviado = false;

    if (cliente?.telefono_wa) {
      let direccion = 'Pereira / Cobertura Domicilio';
      const dirMatch = (reservaActualizada.notas || '').match(/📍\s*Domicilio:\s*([^.[\n]+)/i);
      if (dirMatch && dirMatch[1]) direccion = dirMatch[1].trim();

      let detalleProd = 'tus granizados con licor';
      const prodMatch = (reservaActualizada.notas || '').match(/🍧\s*([^📍[\n]+)/i);
      if (prodMatch && prodMatch[1]) detalleProd = prodMatch[1].trim();

      const nombreCliente = cliente.nombre || 'Cliente';
      const totalFmt = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(reservaActualizada.valor_total || 0);

      let mensajeWhatsApp = '';

      if (nuevoEstado === 'en_preparacion') {
        mensajeWhatsApp =
          `🍧 *¡Tu orden de Graniza2KL está en preparación!* 🍸\n\n` +
          `¡Hola *${nombreCliente}*! Tu pedido ya pasó a la barra de preparación.\n` +
          `Estamos licuando tus frappés con licor bien fríos, pulpa fresca y todos tus toppings listos ❄️✨.\n\n` +
          `📋 *Detalle:* ${detalleProd}\n` +
          `📍 *Dirección de entrega:* ${direccion}\n` +
          `💰 *Total:* ${totalFmt}\n\n` +
          `Te avisaremos en cuanto salga en camino con el repartidor 🛵💨.`;
      } else if (nuevoEstado === 'en_camino' || nuevoEstado === 'en_domicilio') {
        mensajeWhatsApp =
          `🛵💨 *¡Tu pedido de Graniza2KL va en camino!*\n\n` +
          `¡Hola *${nombreCliente}*! Tu orden acaba de ser despachada con nuestro repartidor rumbo a tu ubicación:\n` +
          `📍 *${direccion}*\n\n` +
          `📋 *Llevamos:* ${detalleProd}\n\n` +
          `Ten a la mano tu teléfono por si el repartidor te timbra o llama al llegar. ¡A disfrutar de tus granizados con licor (+18) bien helados! 🍸🍧✨`;
      } else if (nuevoEstado === 'entregado' || nuevoEstado === 'completada') {
        mensajeWhatsApp =
          `✅ *¡Pedido Entregado con Éxito!* 🎉\n\n` +
          `¡Hola *${nombreCliente}*! Tu orden ha sido completada y entregada.\n\n` +
          `¡Muchísimas gracias por elegir a *Graniza2KL - Granizados con Licor*! Esperamos que disfrutes al máximo tus cócteles frappé (+18) 🍸✨.\n\n` +
          `👉 Si deseas pedir de nuevo más tarde o para tu próxima fiesta, solo escribe *HOLA* en este chat. ¡Salud! 🥂🍧`;
      }

      if (mensajeWhatsApp) {
        try {
          await enviarMensajeWhatsApp(
            cliente.telefono_wa,
            mensajeWhatsApp,
            complejo?.whatsapp_token,
            complejo?.whatsapp_phone_number_id
          );
          mensajeEnviado = true;
        } catch (waErr: any) {
          console.error('Error enviando notificación WhatsApp de pedido:', waErr.message);
        }
      }
    }

    res.json({
      success: true,
      reserva: reservaActualizada,
      mensajeEnviado,
    });
  } catch (error: any) {
    console.error('Error actualizando estado de pedido:', error);
    res.status(500).json({ error: error.message });
  }
});

// Métricas y Resumen Financiero filtradas por complejo
app.get('/api/metricas', async (req: Request, res: Response) => {
  try {
    const { complejo_id } = req.query;
    let query = supabase.from('reservas').select('estado, valor_total, valor_anticipo_requerido, canchas!inner(complejo_id)');

    if (complejo_id) {
      query = query.eq('canchas.complejo_id', complejo_id as string);
    }

    const { data: reservas, error } = await query;
    if (error) throw error;

    const totalReservas = reservas?.length || 0;
    const confirmadas = reservas?.filter((r) => r.estado === 'confirmada' || r.estado === 'completada') || [];
    const ingresosTotales = confirmadas.reduce((sum, r) => sum + Number(r.valor_total || 0), 0);
    const anticiposRecaudados = confirmadas.reduce((sum, r) => sum + Number(r.valor_anticipo_requerido || 0), 0);

    res.json({
      total_reservas: totalReservas,
      reservas_confirmadas: confirmadas.length,
      ingresos_estimados: ingresosTotales,
      anticipos_recaudados: anticiposRecaudados,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Tarea de recordatorios automáticos
app.post('/api/cron/recordatorios', async (req: Request, res: Response) => {
  try {
    const resultado = await ReminderService.procesarRecordatoriosProximos();
    await BookingService.liberarReservasExpiradas();
    res.json({ status: 'ok', ...resultado });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Iniciar Servidor
app.listen(PORT, () => {
  console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
  console.log(`📡 Webhook WhatsApp listo en: http://localhost:${PORT}/webhook`);
  console.log(`📱 Vinculación QR Baileys lista en: http://localhost:${PORT}/qr`);
  console.log(`💬 Simulador del Bot listo en: POST http://localhost:${PORT}/api/bot/simulate`);
  console.log(`⏰ Cron Recordatorios listo en: POST http://localhost:${PORT}/api/cron/recordatorios`);

  BaileysService.iniciar().catch((err) => {
    console.error('Error iniciando BaileysService:', err);
  });

  setInterval(async () => {
    try {
      await ReminderService.procesarRecordatoriosProximos();
      await BookingService.liberarReservasExpiradas();
    } catch (e) {
      console.error('Error en tarea programada:', e);
    }
  }, 5 * 60 * 1000);
});
