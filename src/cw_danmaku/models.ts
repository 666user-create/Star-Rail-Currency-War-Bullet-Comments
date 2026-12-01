export enum Screen {
  UNKNOWN = "UNKNOWN",
  IN_GAME = "IN_GAME",
  EVENT_CHOICE = "EVENT_CHOICE",
  SHOP = "SHOP",
  BATTLE = "BATTLE",
  SETTLEMENT = "SETTLEMENT",
}

export enum Priority {
  P0 = "P0",
  P1 = "P1",
  P2 = "P2",
}

export enum DanmakuLayer {
  FORMULA = "formula",
  LLM = "llm",
  AMBIENT = "ambient",
}

export enum EventSource {
  OCR = "ocr",
  TEMPLATE = "template",
  RULE = "rule",
  LLM = "llm",
  AMBIENT = "ambient",
}

export enum State {
  BOOT = "BOOT",
  WAIT_GAME = "WAIT_GAME",
  IN_GAME = "IN_GAME",
  EVENT_CHOICE = "EVENT_CHOICE",
  SHOP = "SHOP",
  BATTLE = "BATTLE",
  SETTLEMENT = "SETTLEMENT",
  UNKNOWN = "UNKNOWN",
}

export interface DanmakuInit {
  text: string;
  layer?: DanmakuLayer;
  priority?: Priority;
  ttl_ms?: number;
  created_ns?: number;
  dedup_key?: string;
}

export class Danmaku {
  text: string;
  layer: DanmakuLayer;
  priority: Priority;
  ttl_ms: number;
  created_ns: number;
  dedup_key: string;

  constructor(init: DanmakuInit) {
    this.text = init.text;
    this.layer = init.layer ?? DanmakuLayer.FORMULA;
    this.priority = init.priority ?? Priority.P1;
    this.ttl_ms = init.ttl_ms ?? 5000;
    this.created_ns = init.created_ns ?? 0;
    this.dedup_key = init.dedup_key ?? "";
  }

  get expires_ns(): number {
    return this.created_ns + this.ttl_ms * 1_000_000;
  }

  isExpired(nowNs: number): boolean {
    return nowNs >= this.expires_ns;
  }

  toJSON() {
    return {
      text: this.text,
      layer: this.layer,
      priority: this.priority,
      ttl_ms: this.ttl_ms,
      created_ns: this.created_ns,
      expires_ns: this.expires_ns,
      dedup_key: this.dedup_key,
    };
  }
}

export interface OptionInit {
  index: number;
  title?: string;
  description?: string;
  numbers?: Record<string, number>;
  confidence?: number;
}

export class Option {
  index: number;
  title: string;
  description: string;
  numbers: Record<string, number>;
  confidence: number;

  constructor(init: OptionInit) {
    this.index = init.index;
    this.title = init.title ?? "";
    this.description = init.description ?? "";
    this.numbers = { ...(init.numbers ?? {}) };
    this.confidence = init.confidence ?? 0.0;
  }

  dedupText(): string {
    const title = (this.title || "").trim().replace(/\s+/g, "");
    const description = (this.description || "").trim().replace(/\s+/g, "");
    return `${title}|${description}`;
  }

  numbersText(): string {
    return Object.keys(this.numbers)
      .sort()
      .map((k) => `${k}=${this.numbers[k]}`)
      .join(",");
  }
}

function optionKey(opt: unknown): string {
  if (opt instanceof Option) {
    return `${opt.index}:${opt.dedupText()}:${opt.numbersText()}`;
  }
  if (opt && typeof opt === "object") {
    const rec = opt as Record<string, unknown>;
    const index = rec.index ?? "?";
    const title = String(rec.title ?? "").trim().replace(/\s+/g, "");
    const description = String(rec.description ?? "").trim().replace(/\s+/g, "");
    const numbers = rec.numbers;
    let nums = "";
    if (numbers && typeof numbers === "object" && !Array.isArray(numbers)) {
      const numRec = numbers as Record<string, unknown>;
      nums = Object.keys(numRec)
        .sort()
        .map((k) => `${k}=${numRec[k]}`)
        .join(",");
    } else if (numbers !== undefined && numbers !== null) {
      nums = String(numbers);
    }
    return `${String(index)}:${title}|${description}:${nums}`;
  }
  return String(opt);
}

export interface GameEventInit {
  event_id: string;
  type: string;
  ts_ns: number;
  screen: string;
  payload?: Record<string, unknown>;
  confidence?: number;
  source?: EventSource | string;
}

export class GameEvent {
  event_id: string;
  type: string;
  ts_ns: number;
  screen: string;
  payload: Record<string, unknown>;
  confidence: number;
  source: EventSource | string;

  constructor(init: GameEventInit) {
    this.event_id = init.event_id;
    this.type = init.type;
    this.ts_ns = init.ts_ns;
    this.screen = init.screen;
    this.payload = init.payload ?? {};
    this.confidence = init.confidence ?? 0.0;
    this.source = init.source ?? EventSource.OCR;
  }

  get options(): Option[] {
    const raw = this.payload.options ?? this.payload.option ?? [];
    if (!Array.isArray(raw)) {
      return [];
    }
    const result: Option[] = [];
    for (const item of raw) {
      if (item instanceof Option) {
        result.push(item);
      } else if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        result.push(
          new Option({
            index: Number(rec.index ?? 0),
            title: String(rec.title ?? ""),
            description: String(rec.description ?? ""),
            numbers: (rec.numbers as Record<string, number>) ?? {},
            confidence: Number(rec.confidence ?? 0.0),
          })
        );
      }
    }
    return result;
  }

  dedupKey(): string {
    const parts: string[] = [this.screen];
    const raw = this.payload.options ?? this.payload.option;
    if (raw === undefined || raw === null) {
      return parts.join("|");
    }
    const items = Array.isArray(raw) ? raw : [raw];
    for (const opt of items) {
      parts.push(optionKey(opt));
    }
    return parts.join("|");
  }

  static create(params: {
    type: string;
    screen: string;
    ts_ns: number;
    payload?: Record<string, unknown>;
    confidence?: number;
    source?: EventSource | string;
  }): GameEvent {
    const event = new GameEvent({
      event_id: "",
      type: params.type,
      ts_ns: params.ts_ns,
      screen: params.screen,
      payload: params.payload ?? {},
      confidence: params.confidence ?? 0.0,
      source: params.source ?? EventSource.OCR,
    });
    event.event_id = `${event.type}:${event.dedupKey()}`;
    return event;
  }
}

export interface Frame {
  ts_ns: number;
  width: number;
  height: number;
  client_rect: [number, number, number, number];
  dpi: [number, number];
  foreground: boolean;
}
