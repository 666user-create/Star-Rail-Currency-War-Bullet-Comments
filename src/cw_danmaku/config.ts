export function asStr(value: unknown, fallback = ""): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

export function asInt(value: unknown, fallback = 0): number {
  if (typeof value === "boolean") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function asFloat(value: unknown, fallback = 0.0): number {
  if (typeof value === "boolean") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function asBool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const low = value.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(low)) return true;
    if (["0", "false", "no", "off"].includes(low)) return false;
  }
  return fallback;
}

export function asTuple2Float(
  value: unknown,
  fallback: [number, number]
): [number, number] {
  if (Array.isArray(value) && value.length === 2) {
    return [asFloat(value[0], fallback[0]), asFloat(value[1], fallback[1])];
  }
  return fallback;
}

export class ProfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfileError";
  }
}

export interface ROI {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function validateROI(roi: ROI): ROI {
  if (roi.x < 0 || roi.x > 1) throw new ProfileError(`ROI.x 越界：${roi.x}`);
  if (roi.y < 0 || roi.y > 1) throw new ProfileError(`ROI.y 越界：${roi.y}`);
  if (roi.w <= 0 || roi.w > 1) throw new ProfileError(`ROI.w 越界：${roi.w}`);
  if (roi.h <= 0 || roi.h > 1) throw new ProfileError(`ROI.h 越界：${roi.h}`);
  return roi;
}

export interface Anchor {
  name: string;
  roi: ROI;
  template: string;
}

export interface Profile {
  name: string;
  width: number;
  height: number;
  ui_scale: number;
  anchors: Anchor[];
  rois: Record<string, ROI>;
  safe_top: [number, number];
  safe_bottom: [number, number];
}

export function parseProfile(data: unknown): Profile {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new ProfileError("Profile 必须是映射");
  }
  const rec = data as Record<string, unknown>;
  const name = asStr(rec.name);
  if (!name) throw new ProfileError("Profile 缺少 name");
  const width = asInt(rec.width, 0);
  const height = asInt(rec.height, 0);
  if (width <= 0 || height <= 0) {
    throw new ProfileError(`Profile 尺寸非法：${width}x${height}`);
  }

  const anchors: Anchor[] = [];
  if (Array.isArray(rec.anchors)) {
    for (const raw of rec.anchors) {
      if (!raw || typeof raw !== "object") throw new ProfileError("Anchor 必须是映射");
      const aRec = raw as Record<string, unknown>;
      const aName = asStr(aRec.name);
      if (!aName) throw new ProfileError("Anchor 缺少 name");
      const roiRaw = aRec.roi;
      if (!roiRaw || typeof roiRaw !== "object") {
        throw new ProfileError(`Anchor ${aName} 缺少 roi`);
      }
      const rRec = roiRaw as Record<string, unknown>;
      anchors.push({
        name: aName,
        roi: validateROI({
          x: asFloat(rRec.x, 0),
          y: asFloat(rRec.y, 0),
          w: asFloat(rRec.w, 0),
          h: asFloat(rRec.h, 0),
        }),
        template: asStr(aRec.template),
      });
    }
  }

  const rois: Record<string, ROI> = {};
  if (rec.rois && typeof rec.rois === "object" && !Array.isArray(rec.rois)) {
    for (const [key, raw] of Object.entries(rec.rois as Record<string, unknown>)) {
      if (!raw || typeof raw !== "object") {
        throw new ProfileError(`ROI ${key} 必须是映射`);
      }
      const rRec = raw as Record<string, unknown>;
      rois[key] = validateROI({
        x: asFloat(rRec.x, 0),
        y: asFloat(rRec.y, 0),
        w: asFloat(rRec.w, 0),
        h: asFloat(rRec.h, 0),
      });
    }
  }

  return {
    name,
    width,
    height,
    ui_scale: asFloat(rec.ui_scale ?? 1.0, 1.0),
    anchors,
    rois,
    safe_top: asTuple2Float(rec.safe_top, [0.06, 0.16]),
    safe_bottom: asTuple2Float(rec.safe_bottom, [0.84, 0.94]),
  };
}

export interface CaptureSettings {
  fps: number;
  target_title: string;
  target_class: string;
  prefer_window_capture: boolean;
}

export interface OcrSettings {
  max_per_sec: number;
  conf_threshold: number;
  scale: number;
  confirm_frames: number;
}

export interface LLMSettings {
  enabled: boolean;
  base_url: string;
  model: string;
  api_key: string;
  timeout_s: number;
  max_calls_per_hour: number;
  max_tokens_per_hour: number;
}

export interface OverlaySettings {
  top_band: [number, number];
  bottom_band: [number, number];
  refresh_ms: number;
  hotkey_toggle: string;
  hotkey_clear: string;
  hotkey_reload: string;
}

export interface Settings {
  profile: string;
  rules_path: string;
  telemetry_dir: string;
  capture: CaptureSettings;
  ocr: OcrSettings;
  llm: LLMSettings;
  overlay: OverlaySettings;
}

export function createDefaultSettings(): Settings {
  return {
    profile: "1920x1080@100",
    rules_path: process.env.RULES_PATH || "data/rules/default.yaml",
    telemetry_dir: "logs",
    capture: {
      fps: 10,
      target_title: "崩坏：星穹铁道",
      target_class: "UnityWndClass",
      prefer_window_capture: true,
    },
    ocr: {
      max_per_sec: 4.0,
      conf_threshold: 0.6,
      scale: 2,
      confirm_frames: 2,
    },
    llm: {
      enabled: asBool(process.env.LLM_ENABLED, false),
      base_url: process.env.LLM_BASE_URL || "",
      model: process.env.LLM_MODEL || "",
      api_key: process.env.LLM_API_KEY ? "[configured]" : "",
      timeout_s: 8.0,
      max_calls_per_hour: 60,
      max_tokens_per_hour: 80_000,
    },
    overlay: {
      top_band: [0.06, 0.16],
      bottom_band: [0.84, 0.94],
      refresh_ms: 250,
      hotkey_toggle: "F8",
      hotkey_clear: "F9",
      hotkey_reload: "F10",
    },
  };
}
