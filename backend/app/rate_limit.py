"""Sliding-Window In-Memory Rate Limiter untuk proteksi brute-force & spam flooding."""
from __future__ import annotations

from collections import defaultdict, deque
import time
from typing import Deque, Dict

from fastapi import HTTPException, Request, status

from .config import settings


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        self._hits.clear()

    def check(self, key: str) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        now = time.monotonic()
        q = self._hits[key]
        cutoff = now - self.window_seconds
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= self.max_requests:
            retry_after = max(1, int(self.window_seconds - (now - q[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Terlalu banyak permintaan. Coba lagi dalam {retry_after} detik.",
                headers={"Retry-After": str(retry_after)},
            )
        q.append(now)


login_rate_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60)
ingest_rate_limiter = SlidingWindowRateLimiter(max_requests=60, window_seconds=60)


def rate_limit_login(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    login_rate_limiter.check(f"login:{ip}")


def rate_limit_ingest(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    ingest_rate_limiter.check(f"ingest:{ip}")
