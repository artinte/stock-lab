from __future__ import annotations

import hashlib
import os
import secrets
import sqlite3
from pathlib import Path

from datetime import datetime, timedelta, timezone


DB_PATH = Path(os.getenv("STOCK_LAB_DB_PATH", "data/stock_lab.db"))
SESSION_DAYS = 30
PBKDF2_ITERATIONS = 310_000


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def init_auth_store() -> None:
    """Initialize the local user/session/watchlist store."""
    with _connect() as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_salt TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_watchlist (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                symbol TEXT NOT NULL,
                name TEXT,
                created_at TEXT NOT NULL,
                UNIQUE(user_id, symbol)
            );

            CREATE INDEX IF NOT EXISTS idx_sessions_user
                ON user_sessions(user_id);
            CREATE INDEX IF NOT EXISTS idx_watchlist_user
                ON user_watchlist(user_id, created_at);
            """
        )
        connection.execute("PRAGMA foreign_keys=ON")


def _password_digest(password: str, salt_hex: str) -> str:
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        PBKDF2_ITERATIONS,
    )
    return digest.hex()


def create_user(username: str, password: str) -> int:
    salt = secrets.token_bytes(16).hex()
    password_hash = _password_digest(password, salt)
    created_at = datetime.now(timezone.utc).isoformat()
    with _connect() as connection:
        cursor = connection.execute(
            """
            INSERT INTO users(username, password_salt, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (username, salt, password_hash, created_at),
        )
        return int(cursor.lastrowid)


def verify_user(username: str, password: str) -> dict | None:
    with _connect() as connection:
        row = connection.execute(
            "SELECT id, username, password_salt, password_hash FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    if row is None:
        return None
    candidate = _password_digest(password, row["password_salt"])
    if not secrets.compare_digest(candidate, row["password_hash"]):
        return None
    return {"id": int(row["id"]), "username": row["username"]}


def create_session(user_id: int) -> tuple[str, int]:
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = datetime.now(timezone.utc)
    expires_at = int((now + timedelta(days=SESSION_DAYS)).timestamp())
    with _connect() as connection:
        connection.execute(
            """
            INSERT INTO user_sessions(token_hash, user_id, expires_at, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (token_hash, user_id, expires_at, now.isoformat()),
        )
    return token, expires_at


def get_session_user(token: str | None) -> dict | None:
    if not token:
        return None
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = int(datetime.now(timezone.utc).timestamp())
    with _connect() as connection:
        row = connection.execute(
            """
            SELECT users.id, users.username
            FROM user_sessions
            JOIN users ON users.id = user_sessions.user_id
            WHERE user_sessions.token_hash = ? AND user_sessions.expires_at > ?
            """,
            (token_hash, now),
        ).fetchone()
        connection.execute(
            "DELETE FROM user_sessions WHERE expires_at <= ?",
            (now,),
        )
    if row is None:
        return None
    return {"id": int(row["id"]), "username": row["username"]}


def delete_session(token: str | None) -> None:
    if not token:
        return
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with _connect() as connection:
        connection.execute(
            "DELETE FROM user_sessions WHERE token_hash = ?",
            (token_hash,),
        )


def list_watchlist(user_id: int) -> list[dict]:
    with _connect() as connection:
        rows = connection.execute(
            """
            SELECT symbol, name, created_at
            FROM user_watchlist
            WHERE user_id = ?
            ORDER BY created_at DESC, symbol
            """,
            (user_id,),
        ).fetchall()
    return [dict(row) for row in rows]


def add_watchlist_item(user_id: int, symbol: str, name: str | None) -> None:
    created_at = datetime.now(timezone.utc).isoformat()
    with _connect() as connection:
        connection.execute(
            """
            INSERT INTO user_watchlist(user_id, symbol, name, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, symbol)
            DO UPDATE SET name = excluded.name
            """,
            (user_id, symbol, name, created_at),
        )


def remove_watchlist_item(user_id: int, symbol: str) -> None:
    with _connect() as connection:
        connection.execute(
            "DELETE FROM user_watchlist WHERE user_id = ? AND symbol = ?",
            (user_id, symbol),
        )
