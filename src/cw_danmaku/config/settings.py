"""配置：应用设置（纯标准库数据类）。"""

from __future__ import annotations

import dataclasses
from dataclasses import dataclass, field
from typing import Any

from .._coerce import as_bool, as_float, as_int, as_str, as_tuple2_float


def _sub(cls: type, data: dict[str, Any] | None) -> Any:
    """从 dict 中挑出该数据类声明的字段构造实例。"""
    data = data or {}
    names = {f.name for f in dataclasses.fields(cls)}  # type: ignore[arg-type]
    return cls(**{k: v for k, v in data.items() if k in names})


@dataclass(slots=True)
class CaptureSettings:
    """捕获设置。"""

    fps: int = 10
    target_title: str = "崩坏：星穹铁道"
    target_class: str = "UnityWndClass"
    prefer_window_capture: bool = True

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "CaptureSettings":
        return _sub(cls, data)

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)


@dataclass(slots=True)
class OcrSettings:
    """识别设置。"""

    max_per_sec: float = 4.0
    conf_threshold: float = 0.6
    scale: int = 2
    confirm_frames: int = 2

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "OcrSettings":
        base = cls()
        raw = data or {}
        return cls(
            max_per_sec=as_float(raw.get("max_per_sec", base.max_per_sec), base.max_per_sec),
            conf_threshold=as_float(raw.get("conf_threshold", base.conf_threshold), base.conf_threshold),
            scale=as_int(raw.get("scale", base.scale), base.scale),
            confirm_frames=as_int(raw.get("confirm_frames", base.confirm_frames), base.confirm_frames),
        )

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)


@dataclass(slots=True)
class LLMSettings:
    """LLM 层设置（默认关闭，规则层离线可用）。"""

    enabled: bool = False
    base_url: str = ""
    model: str = ""
    api_key: str = ""
    timeout_s: float = 8.0
    max_calls_per_hour: int = 60
    max_tokens_per_hour: int = 80_000

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "LLMSettings":
        base = cls()
        raw = data or {}
        return cls(
            enabled=as_bool(raw.get("enabled", base.enabled), base.enabled),
            base_url=as_str(raw.get("base_url", base.base_url), base.base_url),
            model=as_str(raw.get("model", base.model), base.model),
            api_key=as_str(raw.get("api_key", base.api_key), base.api_key),
            timeout_s=as_float(raw.get("timeout_s", base.timeout_s), base.timeout_s),
            max_calls_per_hour=as_int(raw.get("max_calls_per_hour", base.max_calls_per_hour), base.max_calls_per_hour),
            max_tokens_per_hour=as_int(raw.get("max_tokens_per_hour", base.max_tokens_per_hour), base.max_tokens_per_hour),
        )

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)


@dataclass(slots=True)
class OverlaySettings:
    """覆盖层设置。"""

    top_band: tuple[float, float] = (0.06, 0.16)
    bottom_band: tuple[float, float] = (0.84, 0.94)
    refresh_ms: int = 250
    hotkey_toggle: str = "F8"
    hotkey_clear: str = "F9"
    hotkey_reload: str = "F10"

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "OverlaySettings":
        base = cls()
        raw = data or {}
        return cls(
            top_band=as_tuple2_float(raw.get("top_band", base.top_band), base.top_band),
            bottom_band=as_tuple2_float(raw.get("bottom_band", base.bottom_band), base.bottom_band),
            refresh_ms=as_int(raw.get("refresh_ms", base.refresh_ms), base.refresh_ms),
            hotkey_toggle=as_str(raw.get("hotkey_toggle", base.hotkey_toggle), base.hotkey_toggle),
            hotkey_clear=as_str(raw.get("hotkey_clear", base.hotkey_clear), base.hotkey_clear),
            hotkey_reload=as_str(raw.get("hotkey_reload", base.hotkey_reload), base.hotkey_reload),
        )

    def to_dict(self) -> dict[str, Any]:
        data = dataclasses.asdict(self)
        data["top_band"] = list(self.top_band)
        data["bottom_band"] = list(self.bottom_band)
        return data


@dataclass(slots=True)
class Settings:
    """顶层设置。"""

    profile: str = "1920x1080@100"
    rules_path: str = "data/rules/default.yaml"
    telemetry_dir: str = "logs"
    capture: CaptureSettings = field(default_factory=CaptureSettings)
    ocr: OcrSettings = field(default_factory=OcrSettings)
    llm: LLMSettings = field(default_factory=LLMSettings)
    overlay: OverlaySettings = field(default_factory=OverlaySettings)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "Settings":
        raw = data or {}
        return cls(
            profile=as_str(raw.get("profile", "1920x1080@100"), "1920x1080@100"),
            rules_path=as_str(raw.get("rules_path", "data/rules/default.yaml"), "data/rules/default.yaml"),
            telemetry_dir=as_str(raw.get("telemetry_dir", "logs"), "logs"),
            capture=CaptureSettings.from_dict(raw.get("capture")),
            ocr=OcrSettings.from_dict(raw.get("ocr")),
            llm=LLMSettings.from_dict(raw.get("llm")),
            overlay=OverlaySettings.from_dict(raw.get("overlay")),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "profile": self.profile,
            "rules_path": self.rules_path,
            "telemetry_dir": self.telemetry_dir,
            "capture": self.capture.to_dict(),
            "ocr": self.ocr.to_dict(),
            "llm": self.llm.to_dict(),
            "overlay": self.overlay.to_dict(),
        }


__all__ = [
    "CaptureSettings",
    "LLMSettings",
    "OcrSettings",
    "OverlaySettings",
    "Settings",
]
