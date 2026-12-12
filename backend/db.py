"""SQLite3 persistence layer (no ORM, WAL mode, parameterized queries only)."""

from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
from collections.abc import Iterator
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Request

from config import SEED_TENANTS, get_db_path, get_pii_salt


class QuotaExceededError(Exception):
    """Raised when a tenant exceeds its monthly metered request allowance."""

    def __init__(self, tenant_name: str, monthly_limit: int, current_month: str) -> None:
        self.tenant_name = tenant_name
        self.monthly_limit = monthly_limit
        self.current_month = current_month
        super().__init__(
            f"Monthly quota of {monthly_limit} scored requests reached for {tenant_name} ({current_month})."
        )


def utc_now_iso() -> str:
    """Return an ISO-8601 UTC timestamp."""
    return datetime.now(timezone.utc).isoformat()


def current_year_month() -> str:
    """Return the current UTC billing period formatted as YYYY-MM."""
    return datetime.now(timezone.utc).strftime("%Y-%m")


def hash_api_key(raw_key: str) -> str:
    """Compute the SHA-256 hex digest of an API key."""
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def mask_borrower_name(raw_name: str | None) -> str | None:
    """Mask direct borrower name identifiers for DPDP compliance (e.g. 'Rajesh Kumar' -> 'R*** K***')."""
    if raw_name is None:
        return None
    cleaned = " ".join(raw_name.strip().split())
    if not cleaned:
        return None
    parts = cleaned.split(" ")
    masked_parts = [f"{part[0].upper()}***" for part in parts if part]
    return " ".join(masked_parts) if masked_parts else None


def hash_borrower_identifier(raw_name: str | None) -> str | None:
    """Compute a salted SHA-256 hash of a normalized borrower name without storing plain text."""
    if raw_name is None:
        return None
    normalized = " ".join(raw_name.strip().lower().split())
    if not normalized:
        return None
    payload = f"{get_pii_salt()}:{normalized}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def open_connection(db_path: Path | None = None) -> sqlite3.Connection:
    """Open a configured SQLite3 connection in WAL mode with explicit transaction control."""
    target = db_path if db_path is not None else get_db_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(
        str(target),
        timeout=5.0,
        isolation_level=None,
        check_same_thread=False,
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=5000;")
    return conn


def get_db(request: Request) -> Iterator[sqlite3.Connection]:
    """FastAPI dependency providing one SQLite connection per HTTP request."""
    db_path: Path = getattr(request.app.state, "db_path", get_db_path())
    conn = open_connection(db_path)
    try:
        yield conn
    finally:
        conn.close()


def init_db(db_path: Path | None = None, seed: bool = True, print_seed_keys: bool = True) -> list[dict[str, Any]]:
    """Create schema tables/indexes and optionally seed the 3 default NBFC/MFI/co-op tenants."""
    conn = open_connection(db_path)
    try:
        conn.execute("BEGIN IMMEDIATE;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tenants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                plan TEXT NOT NULL,
                monthly_limit INTEGER NOT NULL CHECK (monthly_limit >= 0),
                api_key_hash TEXT NOT NULL UNIQUE,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS monthly_usage (
                tenant_id INTEGER NOT NULL,
                year_month TEXT NOT NULL,
                request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
                updated_at TEXT NOT NULL,
                PRIMARY KEY (tenant_id, year_month),
                FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL,
                tenant_id INTEGER NOT NULL,
                borrower_masked TEXT,
                borrower_ref_hash TEXT,
                loan_amount REAL NOT NULL,
                tenure INTEGER NOT NULL,
                bureau_score REAL NOT NULL,
                risk INTEGER NOT NULL,
                band TEXT NOT NULL,
                decision TEXT NOT NULL,
                top_reasons_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
            );
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_audit_log_tenant_created
            ON audit_log (tenant_id, id DESC);
            """
        )
        conn.execute("COMMIT;")

        if seed:
            return seed_default_tenants(conn, print_keys=print_seed_keys)
        return []
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise
    finally:
        conn.close()


def create_tenant(
    conn: sqlite3.Connection,
    *,
    name: str,
    plan: str,
    monthly_limit: int,
    raw_api_key: str | None = None,
) -> tuple[dict[str, Any], str]:
    """Insert a tenant storing only the SHA-256 hash of its API key and return (tenant, raw_key)."""
    generated_key = raw_api_key if raw_api_key else f"cg_live_{secrets.token_urlsafe(24)}"
    key_hash = hash_api_key(generated_key)
    created_at = utc_now_iso()

    conn.execute("BEGIN IMMEDIATE;")
    try:
        cursor = conn.execute(
            """
            INSERT INTO tenants (name, plan, monthly_limit, api_key_hash, is_active, created_at)
            VALUES (?, ?, ?, ?, 1, ?)
            """,
            (name, plan, monthly_limit, key_hash, created_at),
        )
        tenant_id = int(cursor.lastrowid)
        conn.execute("COMMIT;")
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise

    tenant = {
        "id": tenant_id,
        "name": name,
        "plan": plan,
        "monthly_limit": monthly_limit,
        "created_at": created_at,
    }
    return tenant, generated_key


def seed_default_tenants(
    conn: sqlite3.Connection,
    *,
    print_keys: bool = True,
) -> list[dict[str, Any]]:
    """Seed the 3 default Indian lender tenants once if the tenants table is empty."""
    existing = conn.execute("SELECT COUNT(*) AS cnt FROM tenants;").fetchone()
    if existing is not None and int(existing["cnt"]) > 0:
        return []

    seeded: list[dict[str, Any]] = []
    for spec in SEED_TENANTS:
        tenant, raw_key = create_tenant(
            conn,
            name=str(spec["name"]),
            plan=str(spec["plan"]),
            monthly_limit=int(spec["monthly_limit"]),
        )
        seeded.append({**tenant, "api_key": raw_key})

    if print_keys and seeded:
        print("=== CreditGuard Demo Tenants Seeded (API keys shown ONCE; only SHA-256 hashes stored) ===")
        for item in seeded:
            print(
                f"  - {item['name']} | plan={item['plan']} | limit={item['monthly_limit']}/mo | X-API-Key={item['api_key']}"
            )
        print("=========================================================================================")

    return seeded


def fetch_active_tenants(conn: sqlite3.Connection) -> list[sqlite3.Row]:
    """Fetch all active tenants for constant-time API-key verification."""
    return conn.execute(
        """
        SELECT id, name, plan, monthly_limit, api_key_hash
        FROM tenants
        WHERE is_active = 1
        """
    ).fetchall()


def get_tenant_monthly_usage(
    conn: sqlite3.Connection,
    tenant_id: int,
    year_month: str | None = None,
) -> int:
    """Return a tenant's metered request count for the given billing month."""
    period = year_month if year_month is not None else current_year_month()
    row = conn.execute(
        """
        SELECT request_count
        FROM monthly_usage
        WHERE tenant_id = ? AND year_month = ?
        """,
        (tenant_id, period),
    ).fetchone()
    return int(row["request_count"]) if row is not None else 0


def record_metered_decision(
    conn: sqlite3.Connection,
    *,
    tenant_id: int,
    tenant_name: str,
    monthly_limit: int,
    request_id: str,
    borrower_name: str | None,
    loan_amount: float,
    tenure: int,
    bureau_score: float,
    risk: int,
    band: str,
    decision: str,
    reasons: list[str],
    year_month: str | None = None,
) -> int:
    """Atomically increment monthly usage, enforce quota, and write a DPDP-safe audit log row."""
    period = year_month if year_month is not None else current_year_month()
    now_iso = utc_now_iso()
    borrower_masked = mask_borrower_name(borrower_name)
    borrower_ref_hash = hash_borrower_identifier(borrower_name)
    reasons_json = json.dumps(reasons, ensure_ascii=False)

    conn.execute("BEGIN IMMEDIATE;")
    try:
        row = conn.execute(
            """
            INSERT INTO monthly_usage (tenant_id, year_month, request_count, updated_at)
            VALUES (?, ?, 1, ?)
            ON CONFLICT(tenant_id, year_month) DO UPDATE SET
                request_count = request_count + 1,
                updated_at = excluded.updated_at
            RETURNING request_count
            """,
            (tenant_id, period, now_iso),
        ).fetchone()
        new_count = int(row["request_count"])

        if new_count > monthly_limit:
            conn.execute("ROLLBACK;")
            raise QuotaExceededError(tenant_name, monthly_limit, period)

        conn.execute(
            """
            INSERT INTO audit_log (
                request_id,
                tenant_id,
                borrower_masked,
                borrower_ref_hash,
                loan_amount,
                tenure,
                bureau_score,
                risk,
                band,
                decision,
                top_reasons_json,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                request_id,
                tenant_id,
                borrower_masked,
                borrower_ref_hash,
                float(loan_amount),
                int(tenure),
                float(bureau_score),
                int(risk),
                band,
                decision,
                reasons_json,
                now_iso,
            ),
        )
        conn.execute("COMMIT;")
        return new_count
    except QuotaExceededError:
        raise
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise


def increment_metered_usage(
    conn: sqlite3.Connection,
    *,
    tenant_id: int,
    tenant_name: str,
    monthly_limit: int,
    year_month: str | None = None,
) -> int:
    """Atomically increment monthly usage and enforce quota (used by /simulate including cache hits)."""
    period = year_month if year_month is not None else current_year_month()
    now_iso = utc_now_iso()

    conn.execute("BEGIN IMMEDIATE;")
    try:
        row = conn.execute(
            """
            INSERT INTO monthly_usage (tenant_id, year_month, request_count, updated_at)
            VALUES (?, ?, 1, ?)
            ON CONFLICT(tenant_id, year_month) DO UPDATE SET
                request_count = request_count + 1,
                updated_at = excluded.updated_at
            RETURNING request_count
            """,
            (tenant_id, period, now_iso),
        ).fetchone()
        new_count = int(row["request_count"])

        if new_count > monthly_limit:
            conn.execute("ROLLBACK;")
            raise QuotaExceededError(tenant_name, monthly_limit, period)

        conn.execute("COMMIT;")
        return new_count
    except QuotaExceededError:
        raise
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise


def list_audit_logs_for_tenant(
    conn: sqlite3.Connection,
    *,
    tenant_id: int,
    limit: int,
) -> list[dict[str, Any]]:
    """Fetch recent audit_log entries strictly scoped to the authenticated tenant."""
    rows = conn.execute(
        """
        SELECT
            id,
            request_id,
            borrower_masked,
            loan_amount,
            tenure,
            bureau_score,
            risk,
            band,
            decision,
            top_reasons_json,
            created_at
        FROM audit_log
        WHERE tenant_id = ?
        ORDER BY id DESC
        LIMIT ?
        """,
        (tenant_id, limit),
    ).fetchall()

    items: list[dict[str, Any]] = []
    for row in rows:
        items.append(
            {
                "id": int(row["id"]),
                "request_id": str(row["request_id"]),
                "borrower_masked": row["borrower_masked"],
                "loan_amount": float(row["loan_amount"]),
                "tenure": int(row["tenure"]),
                "bureau_score": float(row["bureau_score"]),
                "risk": int(row["risk"]),
                "band": str(row["band"]),
                "decision": str(row["decision"]),
                "reasons": json.loads(str(row["top_reasons_json"])),
                "created_at": str(row["created_at"]),
            }
        )
    return items
