import { DurableObject } from 'cloudflare:workers';
import type { LiveEvent } from '@colaboradocs/review-core';

/** Lo que dura un ticket: solo el rato entre pedirlo y abrir la conexión. */
const TICKET_TTL_MS = 30_000;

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
  async issueTicket(): Promise<string> {
    const ticket = crypto.randomUUID();
    const tickets = await this.ctx.storage.list<number>({ prefix: 'ticket:' });
    const expired = [...tickets]
      .filter(([, expires]) => expires < Date.now())
      .map(([key]) => key);
    if (expired.length) await this.ctx.storage.delete(expired.slice(0, 128));
    await this.ctx.storage.put(`ticket:${ticket}`, Date.now() + TICKET_TTL_MS);
    return ticket;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(null, { status: 426 });
    }
    const key = `ticket:${new URL(request.url).searchParams.get('ticket')}`;
    const expires = await this.ctx.storage.get<number>(key);
    // `delete` dice si todavía estaba: de dos que llegan a la vez, entra una.
    const fresh = await this.ctx.storage.delete(key);
    if (!fresh || expires === undefined || expires < Date.now()) {
      return new Response(null, { status: 401 });
    }
    const [client, server] = Object.values(new WebSocketPair()) as [
      WebSocket,
      WebSocket,
    ];
    this.ctx.acceptWebSocket(server);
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
}
