import {
  ClientMessageSchema,
  SERVER_EVENT_CHANNELS,
  SUBSCRIPTION_CHANNELS,
  type ClientMessage,
  type ServerEvent,
  type ServerEventPayload,
  type ServerEventType,
  type SubscriptionChannel,
} from "@universe/shared";

/** Minimal socket surface used by the hub (satisfied by `ws.WebSocket`). */
export interface HubSocket {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: "message", listener: (data: unknown) => void): unknown;
  on(event: "close", listener: () => void): unknown;
}

const OPEN = 1;
/** Drop clients that cannot keep up instead of buffering unbounded data. */
const MAX_BUFFERED_BYTES = 4 * 1024 * 1024;

/** Token bucket per client: bursts up to 30 messages, refills 10 per second. Excess is dropped. */
const RATE_CAPACITY = 30;
const RATE_REFILL_PER_SECOND = 10;

interface Client {
  socket: HubSocket;
  channels: Set<SubscriptionChannel>;
  tokens: number;
  refilledAt: number;
}

export type ClientMessageHandler = (message: ClientMessage, reply: (event: ServerEvent) => void) => void | Promise<void>;

export function makeEvent<T extends ServerEventType>(type: T, payload: ServerEventPayload<T>, now = new Date()): ServerEvent {
  return { type, ts: now.toISOString(), payload } as ServerEvent;
}

/** WebSocket fan-out with per-client channel subscriptions (see `SERVER_EVENT_CHANNELS`). */
export class RealtimeHub {
  private readonly clients = new Set<Client>();

  constructor(
    private readonly onMessage: ClientMessageHandler,
    private readonly onError: (error: unknown) => void = () => {},
    private readonly clock: () => number = Date.now,
  ) {}

  get size(): number {
    return this.clients.size;
  }

  /** Registers a socket; `greeting` events are sent immediately (hello, snapshot, state). */
  attach(socket: HubSocket, greeting: ServerEvent[]): void {
    const client: Client = { socket, channels: new Set(SUBSCRIPTION_CHANNELS), tokens: RATE_CAPACITY, refilledAt: this.clock() };
    this.clients.add(client);
    socket.on("close", () => this.clients.delete(client));
    socket.on("message", (raw) => void this.handle(client, raw));
    for (const event of greeting) this.sendTo(client, event, true);
  }

  broadcast(event: ServerEvent): void {
    for (const client of this.clients) this.sendTo(client, event, false);
  }

  emit<T extends ServerEventType>(type: T, payload: ServerEventPayload<T>): void {
    if (this.clients.size === 0) return;
    this.broadcast(makeEvent(type, payload));
  }

  closeAll(): void {
    for (const client of this.clients) client.socket.close(1001, "server shutdown");
    this.clients.clear();
  }

  private sendTo(client: Client, event: ServerEvent, force: boolean): void {
    if (client.socket.readyState !== OPEN) return;
    const channel = SERVER_EVENT_CHANNELS[event.type];
    if (!force && channel && !client.channels.has(channel)) return;
    const buffered = (client.socket as { bufferedAmount?: number }).bufferedAmount ?? 0;
    if (buffered > MAX_BUFFERED_BYTES) {
      client.socket.close(1013, "client too slow");
      this.clients.delete(client);
      return;
    }
    client.socket.send(JSON.stringify(event));
  }

  private allow(client: Client): boolean {
    const now = this.clock();
    client.tokens = Math.min(RATE_CAPACITY, client.tokens + ((now - client.refilledAt) / 1000) * RATE_REFILL_PER_SECOND);
    client.refilledAt = now;
    if (client.tokens < 1) return false;
    client.tokens -= 1;
    return true;
  }

  private async handle(client: Client, raw: unknown): Promise<void> {
    // Flooding (e.g. snapshot requests or speed changes that each trigger a save) is dropped.
    if (!this.allow(client)) return;
    const reply = (event: ServerEvent) => this.sendTo(client, event, true);
    let data: unknown;
    try {
      data = JSON.parse(String(raw));
    } catch {
      reply(makeEvent("error", { code: "VALIDATION_ERROR", message: "Nachricht ist kein gültiges JSON." }));
      return;
    }
    const parsed = ClientMessageSchema.safeParse(data);
    if (!parsed.success) {
      reply(makeEvent("error", { code: "VALIDATION_ERROR", message: "Unbekannte oder ungültige Nachricht." }));
      return;
    }
    if (parsed.data.type === "subscribe") {
      client.channels = new Set(parsed.data.channels);
      return;
    }
    if (parsed.data.type === "ping") {
      reply(makeEvent("pong", { nonce: parsed.data.nonce ?? null }));
      return;
    }
    try {
      await this.onMessage(parsed.data, reply);
    } catch (error) {
      // Do not leak internal details to clients; log them on the server instead.
      this.onError(error);
      reply(makeEvent("error", { code: "INTERNAL_ERROR", message: "Interner Fehler bei der Verarbeitung der Nachricht." }));
    }
  }
}
