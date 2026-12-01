import { GameEvent } from "../models.js";

export type EventHandler = (event: GameEvent) => void;

export class EventBus {
  private _maxsize: number;
  private _queue: GameEvent[] = [];
  private _handlers: EventHandler[] = [];
  dropped = 0;

  constructor(maxsize = 1000) {
    this._maxsize = maxsize;
  }

  subscribe(handler: EventHandler): void {
    if (!this._handlers.includes(handler)) {
      this._handlers.push(handler);
    }
  }

  unsubscribe(handler: EventHandler): void {
    this._handlers = this._handlers.filter((h) => h !== handler);
  }

  publish(event: GameEvent): boolean {
    if (this._queue.length >= this._maxsize) {
      this._queue.shift();
      this.dropped += 1;
      this._queue.push(event);
      return false;
    }
    this._queue.push(event);
    return true;
  }

  poll(): GameEvent | null {
    return this._queue.shift() ?? null;
  }

  drain(maxItems?: number): GameEvent[] {
    const events: GameEvent[] = [];
    while (true) {
      if (maxItems !== undefined && events.length >= maxItems) break;
      const event = this.poll();
      if (!event) break;
      events.push(event);
      for (const handler of [...this._handlers]) {
        try {
          handler(event);
        } catch {
          // 防御：handler 故障不拖垮消费
        }
      }
    }
    return events;
  }

  qsize(): number {
    return this._queue.length;
  }
}
