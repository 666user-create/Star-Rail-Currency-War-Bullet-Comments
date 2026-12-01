export interface TelemetryRecord {
  ts: string;
  kind: string;
  [key: string]: unknown;
}

export class TelemetryLogger {
  private _records: TelemetryRecord[] = [];
  private _maxRecords: number;
  private _silent: boolean;

  constructor(maxRecords = 500, silent = false) {
    this._maxRecords = maxRecords;
    this._silent = silent;
  }

  log(record: Record<string, unknown>): void {
    if (this._silent) return;
    const enriched: TelemetryRecord = {
      kind: String(record.kind ?? "event"),
      ...record,
      ts: typeof record.ts === "string" ? record.ts : new Date().toISOString(),
    };
    this._records.push(enriched);
    if (this._records.length > this._maxRecords) {
      this._records.shift();
    }
  }

  tail(n = 20): TelemetryRecord[] {
    if (this._silent) return [];
    return this._records.slice(-n);
  }

  clear(): void {
    this._records = [];
  }
}
