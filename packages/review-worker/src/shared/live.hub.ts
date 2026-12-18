import { DurableObject } from 'cloudflare:workers';
import type { LiveEvent, PresentPerson } from '@colaboradocs/review-core';
import {
  applyStatus,
  type Connection,
  isPresent,
  newConnection,
  presenceFor,
} from './presence.utils';

/** Lo que dura un ticket: solo el rato entre pedirlo y abrir la conexión. */
const TICKET_TTL_MS = 30_000;

type Ticket = { expires: number; person: PresentPerson };

/**
 * El punto común de las conexiones en vivo (uno por instancia). Usa la hibernación de WebSocket:
 * mientras no pasa nada no corre, y las conexiones siguen abiertas.
 */
export class LiveHub extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    // Responde los latidos sin despertar el objeto.
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('ping', 'pong'),
    );
  }

  /** Un WebSocket del navegador no lleva cabeceras: entra con un ticket de un solo uso. */
  async issueTicket(person: PresentPerson): Promise<string> {
    const ticket = crypto.randomUUID();
    const tickets = await this.ctx.storage.list<Ticket>({ prefix: 'ticket:' });
    const expired = [...tickets]
      .filter(([, value]) => value.expires < Date.now())
      .map(([key]) => key);
    if (expired.length) await this.ctx.storage.delete(expired.slice(0, 128));
    await this.ctx.storage.put<Ticket>(`ticket:${ticket}`, {
      expires: Date.now() + TICKET_TTL_MS,
      person,
    });
    return ticket;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(null, { status: 426 });
    }
    const key = `ticket:${new URL(request.url).searchParams.get('ticket')}`;
    const found = await this.ctx.storage.get<Ticket>(key);
    // `delete` dice si todavía estaba: de dos que llegan a la vez, entra una.
    const fresh = await this.ctx.storage.delete(key);
    if (!fresh || !found || found.expires < Date.now()) {
      return new Response(null, { status: 401 });
    }
    const [client, server] = Object.values(new WebSocketPair()) as [
      WebSocket,
      WebSocket,
    ];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(newConnection(found.person, Date.now()));
    this.sharePresence();
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast(event: LiveEvent): void {
    const message = JSON.stringify(event);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(message);
      } catch {
        // Se está cerrando: al reconectar pide lo atrasado.
      }
    }
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    const current = socket.deserializeAttachment() as Connection | null;
    if (!current || typeof message !== 'string') return;
    const next = applyStatus(current, message, Date.now());
    if (!next) return;
    socket.serializeAttachment(next);
    this.sharePresence();
  }

  override webSocketClose(socket: WebSocket) {
    this.sharePresence(socket);
  }

  override webSocketError(socket: WebSocket) {
    this.sharePresence(socket);
  }

  /** A cada conexión, quiénes están, sin contar la que se está cerrando. */
  private sharePresence(closing?: WebSocket): void {
    const now = Date.now();
    const sockets = this.ctx
      .getWebSockets()
      .filter((socket) => socket !== closing)
      .flatMap((socket) => {
        const connection = socket.deserializeAttachment() as Connection | null;
        if (!connection) return [];
        // Los latidos no despiertan el objeto: su hora se consulta aquí.
        const ping = this.ctx.getWebSocketAutoResponseTimestamp(socket);
        const seenAt = Math.max(connection.seenAt, ping?.getTime() ?? 0);
        return [{ socket, connection: { ...connection, seenAt } }];
      });
    const present = sockets
      .map(({ connection }) => connection)
      .filter((connection) => isPresent(connection, now));
    for (const { socket, connection } of sockets) {
      try {
        socket.send(JSON.stringify(presenceFor(connection, present)));
      } catch {
        // Se está cerrando.
      }
    }
  }
}
