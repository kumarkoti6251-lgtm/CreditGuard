"""API-key authentication (SHA-256 + hmac.compare_digest) and sliding-window rate limiter."""

from __future__ import annotations

import hmac
import math
import sqlite3
import threading
import time
from collections import deque
from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request, Security, status
from fastapi.security import APIKeyHeader

from config import RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_SECONDS
from db import fetch_active_tenants, get_db, hash_api_key

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


@dataclass(frozen=True, slots=True)
class TenantContext:
    """Authenticated lender tenant resolved from X-API-Key."""

    id: int
    name: str
    plan: str
    monthly_limit: int


class SlidingWindowRateLimiter:
    """In-memory per-tenant sliding-window rate limiter (single-worker only)."""

    def __init__(
        self,
        *,
        max_requests: int = RATE_LIMIT_MAX_REQUESTS,
        window_seconds: int = RATE_LIMIT_WINDOW_SECONDS,
    ) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._buckets: dict[int, deque[float]] = {}
        self._lock = threading.Lock()

    def check_and_record(self, tenant_id: int) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds) for the given tenant."""
        now = time.monotonic()
        cutoff = now - self._window_seconds
        with self._lock:
            bucket = self._buckets.get(tenant_id)
            if bucket is None:
                bucket = deque()
                self._buckets[tenant_id] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                oldest = bucket[0]
                retry_after = max(1, math.ceil(self._window_seconds - (now - oldest)))
                return False, retry_after

            bucket.append(now)
            return True, 0

    @property
    def max_requests(self) -> int:
        return self._max_requests

    @property
    def window_seconds(self) -> int:
        return self._window_seconds

    def reset(self) -> None:
        """Clear all rate-limit windows (used by test fixtures)."""
        with self._lock:
            self._buckets.clear()


def verify_api_key(conn: sqlite3.Connection, raw_api_key: str) -> TenantContext | None:
    """Verify an API key using SHA-256 and constant-time hmac.compare_digest."""
    candidate_hash = hash_api_key(raw_api_key)
    matched: TenantContext | None = None

    for row in fetch_active_tenants(conn):
        stored_hash = str(row["api_key_hash"])
        if hmac.compare_digest(stored_hash, candidate_hash):
            matched = TenantContext(
                id=int(row["id"]),
                name=str(row["name"]),
                plan=str(row["plan"]),
                monthly_limit=int(row["monthly_limit"]),
            )
    return matched


def require_tenant(
    request: Request,
    raw_api_key: str | None = Security(api_key_header),
    conn: sqlite3.Connection = Depends(get_db),
) -> TenantContext:
    """Authenticate X-API-Key and enforce per-key sliding-window rate limiting."""
    if not raw_api_key or not raw_api_key.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing X-API-Key header.",
        )

    tenant = verify_api_key(conn, raw_api_key.strip())
    if tenant is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or inactive API key.",
        )

    rate_limiter: SlidingWindowRateLimiter = request.app.state.rate_limiter
    allowed, retry_after = rate_limiter.check_and_record(tenant.id)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Rate limit exceeded ({rate_limiter.max_requests} requests per "
                f"{rate_limiter.window_seconds} seconds). Retry after {retry_after}s."
            ),
            headers={"Retry-After": str(retry_after)},
        )

    request.state.tenant_id = tenant.id
    return tenant
