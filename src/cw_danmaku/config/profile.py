"""标定 Profile：按「分辨率 + UI 缩放」命名，ROI 存相对客户区的比例。"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

from .._coerce import as_float, as_int, as_str, as_tuple2_float


class ProfileError(ValueError):
    """Profile 校验失败。"""


@dataclass(slots=True)
class ROI:
    """归一化矩形（0..1，相对客户区），不存绝对像素。"""

    x: float
    y: float
    w: float
    h: float

    def validate(self) -> None:
        if not 0.0 <= self.x <= 1.0:
            raise ProfileError(f"ROI.x 越界：{self.x}")
        if not 0.0 <= self.y <= 1.0:
            raise ProfileError(f"ROI.y 越界：{self.y}")
        if not 0.0 < self.w <= 1.0:
            raise ProfileError(f"ROI.w 越界：{self.w}")
        if not 0.0 < self.h <= 1.0:
            raise ProfileError(f"ROI.h 越界：{self.h}")

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "ROI":
        roi = cls(
            x=as_float(data.get("x", 0.0)),
            y=as_float(data.get("y", 0.0)),
            w=as_float(data.get("w", 0.0)),
            h=as_float(data.get("h", 0.0)),
        )
        roi.validate()
        return roi

    def as_tuple(self) -> tuple[float, float, float, float]:
        return (self.x, self.y, self.w, self.h)

    def to_dict(self) -> dict[str, float]:
        return {"x": self.x, "y": self.y, "w": self.w, "h": self.h}


@dataclass(slots=True)
class Anchor:
    """锚点：用于模板匹配/状态判定的局部区域。"""

    name: str
    roi: ROI
    template: str = ""

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Anchor":
        name = as_str(data.get("name"))
        if not name:
            raise ProfileError("Anchor 缺少 name")
        roi_raw = data.get("roi")
        if not isinstance(roi_raw, dict):
            raise ProfileError(f"Anchor {name} 缺少 roi")
        return cls(
            name=name,
            roi=ROI.from_dict(roi_raw),
            template=as_str(data.get("template")),
        )

    def to_dict(self) -> dict[str, Any]:
        return {"name": self.name, "roi": self.roi.to_dict(), "template": self.template}


@dataclass(slots=True)
class Profile:
    """一个标定档案。"""

    name: str
    width: int
    height: int
    ui_scale: float = 1.0
    anchors: list[Anchor] = field(default_factory=list)
    rois: dict[str, ROI] = field(default_factory=dict)
    safe_top: tuple[float, float] = (0.06, 0.16)
    safe_bottom: tuple[float, float] = (0.84, 0.94)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "Profile":
        if not isinstance(data, dict):
            raise ProfileError("Profile 必须是映射")
        name = as_str(data.get("name"))
        if not name:
            raise ProfileError("Profile 缺少 name")
        width = as_int(data.get("width"), 0)
        height = as_int(data.get("height"), 0)
        if width <= 0 or height <= 0:
            raise ProfileError(f"Profile 尺寸非法：{width}x{height}")

        anchors: list[Anchor] = []
        for raw in data.get("anchors") or []:
            anchors.append(Anchor.from_dict(raw))

        rois: dict[str, ROI] = {}
        for key, raw in (data.get("rois") or {}).items():
            if not isinstance(raw, dict):
                raise ProfileError(f"ROI {key} 必须是映射")
            rois[key] = ROI.from_dict(raw)

        return cls(
            name=name,
            width=width,
            height=height,
            ui_scale=as_float(data.get("ui_scale", 1.0), 1.0),
            anchors=anchors,
            rois=rois,
            safe_top=as_tuple2_float(data.get("safe_top", (0.06, 0.16)), (0.06, 0.16)),
            safe_bottom=as_tuple2_float(data.get("safe_bottom", (0.84, 0.94)), (0.84, 0.94)),
        )

    @classmethod
    def from_json(cls, text: str) -> "Profile":
        return cls.from_dict(json.loads(text))

    def roi(self, name: str) -> ROI | None:
        return self.rois.get(name)

    def anchor(self, name: str) -> Anchor | None:
        for item in self.anchors:
            if item.name == name:
                return item
        return None

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "width": self.width,
            "height": self.height,
            "ui_scale": self.ui_scale,
            "anchors": [a.to_dict() for a in self.anchors],
            "rois": {k: v.to_dict() for k, v in self.rois.items()},
            "safe_top": list(self.safe_top),
            "safe_bottom": list(self.safe_bottom),
        }


__all__ = ["ROI", "Anchor", "Profile", "ProfileError"]
