"""遥测：JSONL 逐事件追加，易回放、不锁库。"""

from __future__ import annotations

import json
import threading
from datetime import datetime
from pathlib import Path
from typing import Any


class JsonlLogger:
    """线程安全的 JSONL 记录器。

    ``path`` 传 ``None`` 时不写任何文件（供基准等不需要日志的场景）。
    默认不写截图；调试截图需显式开启并只存本地。
    """

    def __init__(self, path: str | Path | None) -> None:
        self._path = Path(path) if path is not None else None
        self._lock = threading.Lock()

    @property
    def path(self) -> Path | None:
        return self._path

    def log(self, record: dict[str, Any]) -> None:
        if self._path is None:
            return
        enriched = dict(record)
        enriched.setdefault("ts", datetime.now().isoformat(timespec="milliseconds"))
        line = json.dumps(enriched, ensure_ascii=False)
        with self._lock:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            with self._path.open("a", encoding="utf-8") as handle:
                handle.write(line + "\n")

    def tail(self, n: int = 20) -> list[dict[str, Any]]:
        """读最后 n 条记录（用于离线检查）。"""
        if self._path is None or not self._path.exists():
            return []
        with self._path.open("r", encoding="utf-8") as handle:
            lines = handle.readlines()
        out: list[dict[str, Any]] = []
        for line in lines[-n:]:
            line = line.strip()
            if line:
                out.append(json.loads(line))
        return out


__all__ = ["JsonlLogger"]
