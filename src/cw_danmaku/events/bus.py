"""事件总线：线程安全、有界队列。"""

from __future__ import annotations

import queue
import threading
from typing import Callable

from ..models.events import GameEvent

Handler = Callable[[GameEvent], None]


class EventBus:
    """有界、线程安全的事件队列。

    - ``publish`` 永不阻塞主流程：队列满时丢弃最旧事件并计数；
    - 消费侧用 ``poll`` 取单条，或 ``drain`` 批量取并回调已订阅的 handler；
    - handler 异常不会让发布/消费链路崩溃。
    """

    def __init__(self, maxsize: int = 1000) -> None:
        self._queue: queue.Queue[GameEvent] = queue.Queue(maxsize=maxsize)
        self._handlers: list[Handler] = []
        self._lock = threading.Lock()
        self.dropped = 0

    def subscribe(self, handler: Handler) -> None:
        with self._lock:
            if handler not in self._handlers:
                self._handlers.append(handler)

    def unsubscribe(self, handler: Handler) -> None:
        with self._lock:
            if handler in self._handlers:
                self._handlers.remove(handler)

    def publish(self, event: GameEvent) -> bool:
        """入队。队列满时丢弃最旧事件，返回是否未触发丢弃。"""
        try:
            self._queue.put_nowait(event)
            return True
        except queue.Full:
            try:
                self._queue.get_nowait()
                self.dropped += 1
            except queue.Empty:  # pragma: no cover - 队列刚满又空出的竞态
                pass
            self._queue.put_nowait(event)
            return False

    def poll(self, timeout: float | None = None) -> GameEvent | None:
        """取一条事件，超时返回 ``None``。"""
        try:
            return self._queue.get(timeout=timeout)
        except queue.Empty:
            return None

    def drain(self, timeout: float = 0.0, max_items: int | None = None) -> list[GameEvent]:
        """批量取事件并回调订阅者，返回取到的事件列表。"""
        events: list[GameEvent] = []
        while True:
            if max_items is not None and len(events) >= max_items:
                break
            event = self.poll(timeout=timeout)
            if event is None:
                break
            events.append(event)
            for handler in list(self._handlers):
                try:
                    handler(event)
                except Exception:  # pragma: no cover - 防御：handler 故障不拖垮消费
                    pass
        return events

    def qsize(self) -> int:
        return self._queue.qsize()


__all__ = ["EventBus", "Handler"]
