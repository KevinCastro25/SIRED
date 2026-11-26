import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  WASocket,
  proto,
  WAMessage,
  jidNormalizedUser,
  areJidsSameUser,
  isJidGroup,
  isJidBroadcast,
  isLidUser,
  Browsers,
} from '@whiskeysockets/baileys';
import pino from 'pino';
// @ts-ignore
import qrcode from 'qrcode-terminal';
import path from 'path';
import fs from 'fs';
import { WhatsAppFlow, BotResponse } from '../bot/whatsappFlow.js';
import { BookingService, Complejo } from './bookingService.js';
import { BotExclusionsService } from './botExclusionsService.js';
import { supabase } from '../config/supabase.js';

export class BaileysService {
  private static socket: WASocket | null = null;
  private static qrCode: string | null = null;
  private static statusConexion: 'DESCONECTADO' | 'ESPERANDO_QR' | 'CONECTANDO' | 'CONECTADO' = 'DESCONECTADO';
  private static procesadosCache = new Set<string>();
  private static mensajeStore = new Map<string, proto.IMessage>();
  public static eventosDebug: Array<{ hora: string; tipo: string; detalle: any }> = [];
  private static isStarting = false;
  private static reconectarTimeout: NodeJS.Timeout | null = null;
  private static flushInterval: NodeJS.Timeout | null = null;

  public static lidToPhoneMap: Map<string, string> = new Map();
  private static ultimoSyncLids = 0;

  public static addDebugEvent(tipo: string, detalle: any) {
    this.eventosDebug.unshift({
      hora: new Date().toLocaleTimeString('es-CO', { timeZone: 'America/Bogota' }),
      tipo,
      detalle,
    });
    if (this.eventosDebug.length > 50) this.eventosDebug.pop();
  }

  private static delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Sincroniza LIDs conocidos en el mapa de sesión
   */
  public static async sincronizarLids(forzar: boolean = false): Promise<void> {
    try {
      if (!this.socket || this.lidToPhoneMap.size === 0) return;
      const ahora = Date.now();
      if (!forzar && ahora - this.ultimoSyncLids < 20000) return;
      this.ultimoSyncLids = ahora;

      const phones = Array.from(this.lidToPhoneMap.values())
        .map((n) => n.replace(/\D/g, ''))
        .filter((n) => {
          const ten = n.length >= 10 ? n.slice(-10) : '';
          return ten.startsWith('3') && ten.length === 10;
        })
        .map((n) => `57${n.slice(-10)}`);

      const uniquePhones = Array.from(new Set(phones));
      if (uniquePhones.length > 0) {
        const results = await this.socket.onWhatsApp(...uniquePhones);
        if (results && Array.isArray(results)) {
          for (const r of results as any[]) {
            if (r.lid && r.jid) {
              const lidId = String(r.lid).split('@')[0].replace(/\D/g, '');
              const phoneId = String(r.jid).split('@')[0].replace(/\D/g, '');
              this.lidToPhoneMap.set(lidId, phoneId);
            }
          }
        }
      }
    } catch (errSync: any) {
      this.addDebugEvent('SYNC_LIDS_ERROR', { error: errSync?.message || String(errSync) });
    }
  }

  /**
   * Restaura la sesión desde Supabase si el disco local está vacío (ej. Render)
   */
  private static async restaurarSesionDesdeSupabase(authDir: string): Promise<boolean> {
    const credsPath = path.join(authDir, 'creds.json');
    if (fs.existsSync(credsPath)) return true;

    try {
      const complejos = await BookingService.getComplejos();
      const tokenData = complejos[0]?.whatsapp_token;
      if (!tokenData || !tokenData.includes('"creds.json"')) return false;

      const bundle = JSON.parse(tokenData);
      let restaurados = 0;
      for (const [nombreArchivo, contenido] of Object.entries(bundle)) {
        const strContenido = contenido as string;
        if (nombreArchivo.startsWith('session-') && strContenido.includes('"pendingPreKey"')) {
          continue;
        }
        fs.writeFileSync(path.join(authDir, nombreArchivo), strContenido, 'utf-8');
        restaurados++;
      }
      console.log(`💾 [Baileys] Sesión restaurada desde Supabase (${restaurados} archivos).`);
      return true;
    } catch {
      // Tolerante si Supabase aún no está configurado en entorno local
      return false;
    }
  }

  /**
   * Respalda automáticamente la sesión de Baileys en Supabase de forma asíncrona
   */
  private static debounceGuardado: NodeJS.Timeout | null = null;
  private static respaldarSesionEnSupabase(authDir: string, inmediato: boolean = false): void {
    if (this.debounceGuardado) clearTimeout(this.debounceGuardado);

    const ejecutarRespaldo = async () => {
      try {
        const credsPath = path.join(authDir, 'creds.json');
        if (!fs.existsSync(credsPath)) return;

        const files = await fs.promises.readdir(authDir);
        const bundle: Record<string, string> = {};
        for (const f of files) {
          const filePath = path.join(authDir, f);
          try {
            const stat = await fs.promises.stat(filePath);
            if (stat.isFile()) {
              bundle[f] = await fs.promises.readFile(filePath, 'utf-8');
            }
          } catch {}
        }

        const serialized = JSON.stringify(bundle);
        const complejos = await BookingService.getComplejos();
        const complejoId = complejos[0]?.id;
        if (complejoId) {
          await supabase
            .from('complejos')
            .update({ whatsapp_token: serialized })
            .eq('id', complejoId);
          console.log(`💾 [Baileys] Sesión respaldada en Supabase (${Object.keys(bundle).length} archivos).`);
        }
      } catch {
        // Silencioso si Supabase aún no está conectado
      }
    };

    if (inmediato) {
      ejecutarRespaldo();
    } else {
      this.debounceGuardado = setTimeout(ejecutarRespaldo, 4500);
    }
  }

  /**
   * Inicializa la conexión de WhatsApp Web mediante Baileys
   */
  static async iniciar(): Promise<void> {
    if (this.isStarting) {
      console.log('[Baileys] ⏳ Ya hay una inicialización en curso.');
      return;
    }
    this.isStarting = true;

    if (this.reconectarTimeout) {
      clearTimeout(this.reconectarTimeout);
      this.reconectarTimeout = null;
    }

    if (this.socket) {
      try {
        this.socket.ev.removeAllListeners('connection.update');
        this.socket.ev.removeAllListeners('creds.update');
        this.socket.ev.removeAllListeners('messages.upsert');
        this.socket.end(undefined);
      } catch {}
      this.socket = null;
    }

    try {
      const authDir = path.join(process.cwd(), 'baileys_auth_info');
      if (!fs.existsSync(authDir)) {
        fs.mkdirSync(authDir, { recursive: true });
      }

      await this.restaurarSesionDesdeSupabase(authDir);

      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const originalKeysSet = state.keys.set.bind(state.keys);
      state.keys.set = async (data) => {
        await originalKeysSet(data);
        this.respaldarSesionEnSupabase(authDir);
      };

      const { version } = await fetchLatestBaileysVersion();

      console.log('\n======================================================');
      console.log('🤖 INICIANDO SERVICIO DE WHATSAPP QR (BAILEYS) - SIRED');
      console.log(`📦 Protocolo WhatsApp Web: ${version.join('.')}`);
      console.log('======================================================\n');

      this.statusConexion = 'CONECTANDO';

      const noopPlaceholderCache = {
        get: <T>(_key: string): T | undefined => true as unknown as T,
        set: (): void => {},
        del: (): void => {},
        flushAll: (): void => {},
      };

      this.socket = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'warn' }),
        browser: Browsers.windows('Desktop'),
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        markOnlineOnConnect: false,
        placeholderResendCache: noopPlaceholderCache,
        shouldIgnoreJid: (jid) =>
          !jid ? false : Boolean(isJidBroadcast(jid) || isJidGroup(jid) || jid.endsWith('@newsletter') || jid.includes('@broadcast')),
        generateHighQualityLinkPreview: true,
        defaultQueryTimeoutMs: 60000,
        keepAliveIntervalMs: 25000,
        emitOwnEvents: false,
        retryRequestDelayMs: 150,
        getMessage: async (key) => {
          if (key?.id && this.mensajeStore.has(key.id)) {
            return this.mensajeStore.get(key.id);
          }
          return undefined;
        },
      });

      if (this.flushInterval) clearInterval(this.flushInterval);
      this.flushInterval = setInterval(() => {
        try {
          if (this.socket?.ev?.isBuffering()) {
            this.socket.ev.flush();
          }
        } catch {}
      }, 300);

      this.socket.ev.process(async (events) => {
        if (events['creds.update']) {
          try {
            await saveCreds();
            this.respaldarSesionEnSupabase(authDir);
          } catch (e) {
            console.error('[Baileys] Error guardando credenciales:', e);
          }
        }

        if (events['connection.update']) {
          const { connection, lastDisconnect, qr } = events['connection.update'];

          if (qr) {
            this.qrCode = qr;
            this.statusConexion = 'ESPERANDO_QR';
            console.log('\n📲 ESCANEA ESTE CÓDIGO QR EN WHATSAPP (O DESDE EL DASHBOARD SIRED):\n');
            qrcode.generate(qr, { small: true });
          }

          if (connection === 'close') {
            this.statusConexion = 'DESCONECTADO';
            const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
            const debeReconectar = statusCode !== DisconnectReason.loggedOut;

            this.addDebugEvent('CONEXION_CERRADA', { statusCode, debeReconectar });
            console.log(`⚠️ [Baileys] Conexión cerrada (Código: ${statusCode}). Reconectando: ${debeReconectar}`);

            if (this.reconectarTimeout) {
              clearTimeout(this.reconectarTimeout);
              this.reconectarTimeout = null;
            }

            if (statusCode === DisconnectReason.loggedOut) {
              console.log('❌ [Baileys] Sesión cerrada desde el celular. Limpiando credenciales...');
              try {
                fs.rmSync(authDir, { recursive: true, force: true });
                const complejos = await BookingService.getComplejos();
                if (complejos[0]?.id) {
                  await supabase.from('complejos').update({ whatsapp_token: null }).eq('id', complejos[0].id);
                }
              } catch {}
              this.reconectarTimeout = setTimeout(() => this.iniciar(), 6000);
            } else if (debeReconectar) {
              this.reconectarTimeout = setTimeout(() => this.iniciar(), 6000);
            }
          } else if (connection === 'open') {
            this.statusConexion = 'CONECTADO';
            this.qrCode = null;
            this.addDebugEvent('CONEXION_ABIERTA', { usuario: this.socket?.user?.id });
            console.log('\n✅ [Baileys] ¡CONECTADO EXITOSAMENTE A WHATSAPP!');
            console.log(`📱 Usuario conectado: ${this.socket?.user?.id || 'Sesión Activa'}\n`);
            this.respaldarSesionEnSupabase(authDir);
          }
        }

        if (events['messages.upsert']) {
          const { messages, type } = events['messages.upsert'];
          this.addDebugEvent('UPSERT_EVENTO', { tipo: type, cantidad: messages.length });

          for (const m of messages) {
            try {
              await this.procesarMensajeEntrante(m);
            } catch (err) {
              console.error('[Baileys] Error procesando mensaje entrante:', err);
            }
          }
        }
      });
    } catch (err) {
      console.error('[Baileys] Error iniciando servicio:', err);
      this.statusConexion = 'DESCONECTADO';
    } finally {
      this.isStarting = false;
    }
  }

  /**
   * Limpia credenciales y solicita un nuevo código QR
   */
  public static async desvincularYReiniciar(): Promise<void> {
    const authDir = path.join(process.cwd(), 'baileys_auth_info');
    try {
      if (this.socket) {
        try {
          this.socket.end(new Error('Reinicio manual solicitado'));
        } catch {}
        this.socket = null;
      }
      fs.rmSync(authDir, { recursive: true, force: true });
      try {
        const complejos = await BookingService.getComplejos();
        if (complejos[0]?.id) {
          await supabase.from('complejos').update({ whatsapp_token: null }).eq('id', complejos[0].id);
        }
      } catch {}
      this.statusConexion = 'DESCONECTADO';
      this.qrCode = null;
      this.procesadosCache.clear();
      this.eventosDebug = [];
      console.log('🔄 [Baileys] Sesión desvinculada. Generando nuevo QR...');
      setTimeout(() => this.iniciar(), 1000);
    } catch (err) {
      console.error('[Baileys] Error desvinculando sesión:', err);
    }
  }

  /**
   * Reconecta suavemente sin borrar credenciales
   */
  public static async reconectarSuave(): Promise<void> {
    try {
      this.addDebugEvent('RECONEXION_MANUAL', { timestamp: new Date().toISOString() });
      if (this.socket) {
        try {
          this.socket.end(new Error('Manual reconnect'));
        } catch {}
      }
      setTimeout(() => this.iniciar(), 2000);
    } catch (e: any) {
      console.error('[Baileys] Error reconectando:', e?.message);
    }
  }

  /**
   * Procesa cada mensaje entrante con deduplicación, control de exclusiones y flujo SIRED
   */
  public static async procesarMensajeEntrante(m: WAMessage): Promise<void> {
    if (!this.socket) return;

    const rawJid = m.key?.remoteJid || '';
    if (!m.message || !m.key) {
      if (m.messageStubType === 2 && m.key?.fromMe && m.key?.id?.startsWith('3EB0') && rawJid) {
        this.socket.sendReceipt(rawJid, undefined, [m.key.id], 'sender' as any).catch(() => {});
      }
      return;
    }

    if (m.key.id && m.message) {
      this.mensajeStore.set(m.key.id, m.message);
    }

    if (
      !rawJid ||
      isJidGroup(rawJid) ||
      isJidBroadcast(rawJid) ||
      rawJid.includes('@broadcast') ||
      rawJid.endsWith('@newsletter')
    ) {
      return;
    }

    const normalizedJid = jidNormalizedUser(rawJid);
    const msgId = m.key.id || '';
    if (!msgId || this.procesadosCache.has(msgId)) return;
    this.procesadosCache.add(msgId);
    if (this.procesadosCache.size > 2000) this.procesadosCache.clear();

    const participantJid = m.key?.participant ? jidNormalizedUser(m.key.participant) : '';
    if (isLidUser(normalizedJid) && participantJid && !isLidUser(participantJid)) {
      const lidRaw = normalizedJid.split('@')[0].replace(/\D/g, '');
      const telReal = participantJid.split('@')[0].replace(/\D/g, '');
      if (telReal.length >= 10) {
        this.lidToPhoneMap.set(lidRaw, telReal);
      }
    }

    let telefonoLimpio = normalizedJid.split('@')[0].replace(/\D/g, '');
    if (isLidUser(normalizedJid) && !this.lidToPhoneMap.has(telefonoLimpio)) {
      await this.sincronizarLids();
    }
    if (this.lidToPhoneMap.has(telefonoLimpio)) {
      telefonoLimpio = this.lidToPhoneMap.get(telefonoLimpio)!;
    }

    if (m.key.fromMe) {
      const myNormalizedJid = this.socket.user?.id ? jidNormalizedUser(this.socket.user.id) : '';
      const myNormalizedLid = this.socket.user?.lid ? jidNormalizedUser(this.socket.user.lid) : '';
      const esChatPropio =
        (myNormalizedJid && areJidsSameUser(normalizedJid, myNormalizedJid)) ||
        (myNormalizedLid && areJidsSameUser(normalizedJid, myNormalizedLid)) ||
        telefonoLimpio === this.socket.user?.id?.split(':')[0]?.replace(/\D/g, '');

      if (!esChatPropio) return;
    }

    // Verificar lista de exclusión (números silenciados para atención manual)
    const esExcluido = await BotExclusionsService.esNumeroExcluido(telefonoLimpio);
    if (esExcluido) {
      this.addDebugEvent('IGNORADO_ATENCION_HUMANA', { telefonoLimpio });
      console.log(`[Baileys] 👤 Mensaje de ${telefonoLimpio} ignorado (en lista de exclusión).`);
      return;
    }

    let messageContent: any = m.message;
    while (
      messageContent?.ephemeralMessage?.message ||
      messageContent?.viewOnceMessage?.message ||
      messageContent?.viewOnceMessageV2?.message ||
      messageContent?.documentWithCaptionMessage?.message ||
      messageContent?.deviceSentMessage?.message
    ) {
      messageContent =
        messageContent.ephemeralMessage?.message ||
        messageContent.viewOnceMessage?.message ||
        messageContent.viewOnceMessageV2?.message ||
        messageContent.documentWithCaptionMessage?.message ||
        messageContent.deviceSentMessage?.message;
    }

    let texto =
      messageContent.conversation ||
      messageContent.extendedTextMessage?.text ||
      messageContent.imageMessage?.caption ||
      '';

    if (messageContent.buttonsResponseMessage) {
      texto =
        messageContent.buttonsResponseMessage.selectedButtonId ||
        messageContent.buttonsResponseMessage.selectedDisplayText ||
        '';
    } else if (messageContent.templateButtonReplyMessage) {
      texto =
        messageContent.templateButtonReplyMessage.selectedId ||
        messageContent.templateButtonReplyMessage.selectedDisplayText ||
        '';
    } else if (messageContent.interactiveResponseMessage) {
      const nativeFlow = messageContent.interactiveResponseMessage.nativeFlowResponseMessage;
      if (nativeFlow?.paramsJson) {
        try {
          const parsed = JSON.parse(nativeFlow.paramsJson);
          texto = parsed.id || messageContent.interactiveResponseMessage.body?.text || '';
        } catch {
          texto = messageContent.interactiveResponseMessage.body?.text || '';
        }
      } else {
        texto = messageContent.interactiveResponseMessage.body?.text || '';
      }
    } else if (messageContent.listResponseMessage?.singleSelectReply?.selectedRowId) {
      texto = messageContent.listResponseMessage.singleSelectReply.selectedRowId;
    }

    let directBuffer: Buffer | undefined;
    let mediaType: string | undefined;

    if (messageContent.imageMessage) {
      try {
        const stream = await downloadMediaMessage(m as any, 'buffer', {});
        directBuffer = stream as Buffer;
        mediaType = messageContent.imageMessage.mimetype || 'image/jpeg';
        if (!texto) texto = 'comprobante_imagen';
      } catch (mediaErr) {
        console.error('[Baileys] Error descargando imagen:', mediaErr);
      }
    }

    if (!texto && !directBuffer) return;

    await this.delay(900 + Math.random() * 800);

    let complejo: Complejo;
    try {
      const complejos = await BookingService.getComplejos();
      if (!complejos || complejos.length === 0) {
        await this.enviarConTipeoHumano(
          rawJid,
          '⚠️ El sistema de reservas aún no tiene complejos configurados en la base de datos.'
        );
        return;
      }
      complejo = complejos[0];
    } catch {
      return;
    }

    const nombrePush = m.pushName || undefined;
    const telefonoNormalizado = telefonoLimpio.startsWith('57')
      ? telefonoLimpio
      : telefonoLimpio.length === 10
      ? `57${telefonoLimpio}`
      : telefonoLimpio;

    const jidDestino = m.key.fromMe ? `${telefonoNormalizado}@s.whatsapp.net` : rawJid;

    if (directBuffer) {
      const nombreDest = nombrePush ? ` ${nombrePush}` : '';
      await this.enviarConTipeoHumano(
        jidDestino,
        `⚽ *¡Hola${nombreDest}!* Recibimos tu comprobante de pago.\n\n⏳ Estamos validando la transferencia con nuestra IA, espera un momento...`
      );
    }

    const respuestaBot = await WhatsAppFlow.procesarMensaje(
      telefonoNormalizado,
      texto,
      nombrePush,
      complejo,
      undefined,
      mediaType,
      directBuffer
    );

    await this.enviarConTipeoHumano(jidDestino, respuestaBot);
  }

  private static async enviarConTipeoHumano(remoteJid: string, response: string | BotResponse): Promise<void> {
    if (!this.socket) return;

    const targetJid = jidNormalizedUser(remoteJid);
    const textoFinal = this.formatearTextoParaBaileys(response);
    if (!textoFinal.trim()) return;

    try {
      await this.socket.sendPresenceUpdate('composing', targetJid);
    } catch {}

    const msTipeo = Math.min(1200 + textoFinal.length * 8, 3200) + Math.random() * 400;
    await this.delay(msTipeo);

    try {
      await this.socket.sendPresenceUpdate('paused', targetJid);
    } catch {}

    try {
      const sent = await this.socket.sendMessage(targetJid, { text: textoFinal });
      if (sent?.key?.id) {
        this.procesadosCache.add(sent.key.id);
        if (sent.message) this.mensajeStore.set(sent.key.id, sent.message);
      }
      this.addDebugEvent('RESPUESTA_TEXTO_ENVIADA', { destinatario: targetJid, preview: textoFinal.slice(0, 60) });
    } catch (sendErr) {
      console.error('[Baileys] ❌ Error enviando mensaje a:', targetJid, sendErr);
      if (isLidUser(targetJid)) {
        const lidOnly = targetJid.split('@')[0].replace(/\D/g, '');
        const telReal = this.lidToPhoneMap.get(lidOnly);
        if (telReal) {
          try {
            const sentFallback = await this.socket.sendMessage(`${telReal}@s.whatsapp.net`, { text: textoFinal });
            if (sentFallback?.key?.id) this.procesadosCache.add(sentFallback.key.id);
          } catch {}
        }
      }
    }
  }

  /**
   * Convierte listas interactivas de WhatsApp Cloud API a opciones numeradas limpias para Baileys
   */
  public static formatearTextoParaBaileys(response: string | BotResponse): string {
    if (typeof response === 'string') return response;

    let texto = response.texto || '';

    if (response.interactive) {
      if (response.interactive.type === 'list') {
        const sections = response.interactive.action?.sections || [];
        const itemsText: string[] = [];
        let indexGlobal = 1;

        for (const sec of sections) {
          if (sec.title) {
            itemsText.push(`\n📌 *${sec.title.toUpperCase()}*`);
          }
          for (const row of sec.rows || []) {
            const desc = row.description ? ` _(${row.description})_` : '';
            itemsText.push(`${indexGlobal}️⃣ *${row.title}*${desc}`);
            indexGlobal++;
          }
        }

        if (itemsText.length > 0) {
          texto += `\n\n${itemsText.join('\n')}\n\n👉 *Responde con el número de tu opción o escribe el nombre.*`;
        }
      } else if (response.interactive.type === 'cta_url') {
        const action = response.interactive.action as any;
        const url = action?.parameters?.url;
        const label = action?.parameters?.display_text || 'Abrir enlace';
        if (url && !texto.includes(url)) {
          texto += `\n\n🔗 *${label}:*\n${url}`;
        }
      }
    }

    return texto;
  }

  /**
   * Envía un mensaje proactivo o recordatorio directo a través de Baileys si está conectado
   */
  static async enviarMensajeDirecto(
    telefono: string,
    mensaje: string | BotResponse
  ): Promise<boolean> {
    if (!this.socket || this.statusConexion !== 'CONECTADO') {
      return false;
    }

    let clean = telefono.replace(/\D/g, '');
    if (clean.length === 10 && clean.startsWith('3')) {
      clean = `57${clean}`;
    }

    if (await BotExclusionsService.esNumeroExcluido(clean)) {
      console.log(`[Baileys] Envío directo a ${clean} omitido (en lista de exclusión).`);
      return false;
    }

    const remoteJid = `${clean}@s.whatsapp.net`;
    await this.enviarConTipeoHumano(remoteJid, mensaje);
    return true;
  }

  static getEstado() {
    return {
      status: this.statusConexion,
      tieneQr: !!this.qrCode,
      qr: this.qrCode,
      usuarioConectado: this.socket?.user?.id || null,
    };
  }
}
