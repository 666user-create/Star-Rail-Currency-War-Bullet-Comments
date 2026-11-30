"""规则加载：YAML/JSON → RuleSet，带校验与热加载保护。"""

from __future__ import annotations

import json
from pathlib import Path

from . import miniyaml
from .schema import RuleSet, parse_ruleset


def _load_text(text: str, suffix: str) -> object:
    if suffix == ".json":
        return json.loads(text or "{}")
    # 优先使用 PyYAML（若环境已安装），否则回退到内置 YAML 子集解析器。
    try:
        import yaml  # type: ignore

        return yaml.safe_load(text) or {}
    except ImportError:
        return miniyaml.load(text)


def load_ruleset(path: str | Path) -> RuleSet:
    """从 YAML/JSON 文件加载规则集合。校验失败抛 ``ValueError``。"""
    file_path = Path(path)
    text = file_path.read_text(encoding="utf-8")
    data = _load_text(text, file_path.suffix.lower())
    return parse_ruleset(data)


def load_or_keep(current: RuleSet, path: str | Path) -> tuple[RuleSet, str | None]:
    """热加载：失败时保留当前规则集，返回 ``(ruleset, 错误信息)``。"""
    try:
        return load_ruleset(path), None
    except (ValueError, OSError, json.JSONDecodeError) as exc:
        return current, f"{type(exc).__name__}: {exc}"


__all__ = ["load_ruleset", "load_or_keep"]
