import type {
  LiveEvent,
  LiveStatus,
  PresenceEvent,
} from '@colaboradocs/review-core';

const PING_MS = 30_000;
const MIN_RETRY_MS = 1_000;
const MAX_RETRY_MS = 60_000;

type LiveOptions = {
  ticket: () => Promise<string>;
  onEvent: (event: LiveEvent) => void;
  /** Al conectar (también al reconectar): lo que pasó mientras tanto no llegó y hay que pedirlo. */
  onOpen: (send: (status: LiveStatus) => void) => void;
  onPresence: (event: PresenceEvent) => void;
  /** Se cayó: lo que se sabía de quién está ya no vale. */
  onClose: () => void;
};

/**
 * El canal en vivo: avisa qué cambió. Se reconecta solo con esperas cada vez más largas; si la
 * instancia no lo tiene (404), no insiste y queda el sondeo. Devuelve cómo cerrarlo.
 */
export function connectLive(options: LiveOptions): () => void {
  let stopped = false;
  let socket: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let wait = MIN_RETRY_MS;

  function again() {
    clearInterval(ping);
    if (stopped) return;
    retry = setTimeout(() => void connect(), wait);
    wait = Math.min(wait * 2, MAX_RETRY_MS);
  }

  async function connect() {
    let ticket: unknown;
    try {
      ticket = await options.ticket();
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status !== 404 && status !== 401) again();
      return;
    }
    if (stopped || typeof ticket !== 'string') return;
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(
      `${scheme}://${location.host}/api/live?ticket=${ticket}`,
    );
    let answered = true;
    socket.onopen = () => {
      wait = MIN_RETRY_MS;
      ping = setInterval(() => {
        // Un teléfono puede matar la conexión sin avisar: sin respuesta al latido, se rehace.
        if (!answered) return socket?.close();
        answered = false;
        socket?.send('ping');
      }, PING_MS);
      options.onOpen((status) => {
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify(status));
        }
      });
    };
    socket.onmessage = (message) => {
      answered = true;
      if (message.data === 'pong') return;
      const event = JSON.parse(String(message.data)) as
        | LiveEvent
        | PresenceEvent;
      if (event.type === 'presence') options.onPresence(event);
      else options.onEvent(event);
    };
    socket.onclose = () => {
      options.onClose();
      again();
    };
  }

  if (typeof WebSocket !== 'undefined') void connect();

  return () => {
    stopped = true;
    clearTimeout(retry);
    clearInterval(ping);
    socket?.close();
  };
}
