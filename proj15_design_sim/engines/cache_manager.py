"""Content-Addressable Cache Manager for RoboCAD Studio.

Hashes canonical JSON parameters (SHA-256) so unchanged B-Rep parts,
tessellations, and simulation artifacts are served instantly on CPU.
"""

from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path
from typing import Any, Callable, TypeVar

T = TypeVar("T")


class ContentAddressableCache:
    """Two-tier (in-memory LRU + optional disk JSON) content-addressable cache."""

    def __init__(self, cache_dir: Path | None = None, max_memory_entries: int = 128) -> None:
        self.cache_dir = cache_dir
        if self.cache_dir is not None:
            self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.max_memory_entries = max_memory_entries
        self._memory: dict[str, tuple[float, Any]] = {}
        self.hits = 0
        self.misses = 0

    @staticmethod
    def compute_key(namespace: str, payload: Any) -> str:
        serialized = json.dumps(
            {"ns": namespace, "payload": payload},
            sort_keys=True,
            separators=(",", ":"),
            default=str,
        )
        return hashlib.sha256(serialized.encode("utf-8")).hexdigest()[:24]

    def get(self, key: str) -> Any | None:
        if key in self._memory:
            self.hits += 1
            _, value = self._memory[key]
            self._memory[key] = (time.monotonic(), value)
            return value

        if self.cache_dir is not None:
            disk_path = self.cache_dir / f"{key}.json"
            if disk_path.exists():
                try:
                    value = json.loads(disk_path.read_text(encoding="utf-8"))
                    self._put_memory(key, value)
                    self.hits += 1
                    return value
                except (OSError, json.JSONDecodeError):
                    pass

        self.misses += 1
        return None

    def set(self, key: str, value: Any, persist: bool = False) -> None:
        self._put_memory(key, value)
        if persist and self.cache_dir is not None:
            disk_path = self.cache_dir / f"{key}.json"
            try:
                disk_path.write_text(json.dumps(value), encoding="utf-8")
            except (OSError, TypeError):
                pass

    def _put_memory(self, key: str, value: Any) -> None:
        if len(self._memory) >= self.max_memory_entries and key not in self._memory:
            oldest_key = min(self._memory.items(), key=lambda item: item[1][0])[0]
            del self._memory[oldest_key]
        self._memory[key] = (time.monotonic(), value)

    def get_or_compute(
        self,
        namespace: str,
        payload: Any,
        compute_fn: Callable[[], T],
        persist: bool = False,
    ) -> tuple[T, bool, str]:
        """Return (result, cache_hit, cache_key)."""
        key = self.compute_key(namespace, payload)
        cached = self.get(key)
        if cached is not None:
            return cached, True, key
        result = compute_fn()
        self.set(key, result, persist=persist)
        return result, False, key

    def clear(self) -> None:
        self._memory.clear()
        if self.cache_dir is not None and self.cache_dir.exists():
            for path in self.cache_dir.glob("*.json"):
                try:
                    path.unlink()
                except OSError:
                    pass

    def stats(self) -> dict[str, Any]:
        total = self.hits + self.misses
        return {
            "entries_in_memory": len(self._memory),
            "hits": self.hits,
            "misses": self.misses,
            "hit_rate": round(self.hits / total, 4) if total > 0 else 0.0,
        }
