from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "data" / "halve.db"


def get_db_path() -> Path:
    env_path = os.getenv("HALVE_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


def get_connection() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS daily_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                day_key TEXT NOT NULL,
                player_id TEXT NOT NULL,
                avg_error REAL NOT NULL,
                total_score INTEGER NOT NULL,
                round_errors_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(day_key, player_id)
            );
            CREATE INDEX IF NOT EXISTS idx_daily_day_error
                ON daily_runs(day_key, avg_error);

            CREATE TABLE IF NOT EXISTS endless_scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_id TEXT NOT NULL,
                nickname TEXT NOT NULL,
                score INTEGER NOT NULL,
                streak INTEGER NOT NULL,
                avg_error REAL NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_endless_score
                ON endless_scores(score DESC, avg_error ASC);
            """
        )


def upsert_daily_run(
    day_key: str,
    player_id: str,
    avg_error: float,
    total_score: int,
    round_errors: list[float],
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO daily_runs (day_key, player_id, avg_error, total_score, round_errors_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(day_key, player_id) DO NOTHING
            """,
            (
                day_key,
                player_id,
                avg_error,
                total_score,
                json.dumps(round_errors),
                now_iso,
            ),
        )
        conn.commit()
    return compute_daily_stats(day_key, avg_error)


def compute_daily_stats(
    day_key: str,
    player_avg_error: float | None = None,
) -> dict[str, Any]:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_players,
                AVG(avg_error) AS avg_error,
                MIN(avg_error) AS best_error
            FROM daily_runs
            WHERE day_key = ?
            """,
            (day_key,),
        ).fetchone()

        total_players = int(row["total_players"]) if row else 0
        global_avg = round(float(row["avg_error"]), 2) if row and row["avg_error"] is not None else None
        best_error = round(float(row["best_error"]), 2) if row and row["best_error"] is not None else None

        percentile: float | None = None
        rank: int | None = None

        if player_avg_error is not None and total_players > 0:
            counts = conn.execute(
                """
                SELECT
                    SUM(CASE WHEN avg_error > ? THEN 1 ELSE 0 END) AS worse_count,
                    SUM(CASE WHEN avg_error < ? THEN 1 ELSE 0 END) AS better_count
                FROM daily_runs
                WHERE day_key = ?
                """,
                (player_avg_error, player_avg_error, day_key),
            ).fetchone()
            worse = int(counts["worse_count"] or 0)
            better = int(counts["better_count"] or 0)
            rank = better + 1
            if total_players == 1:
                percentile = 100.0
            else:
                percentile = round((worse / (total_players - 1)) * 100.0, 1)

        return {
            "day_key": day_key,
            "total_players": total_players,
            "avg_error": global_avg,
            "best_error": best_error,
            "percentile": percentile,
            "rank": rank,
        }


def insert_endless_score(
    player_id: str,
    nickname: str,
    score: int,
    streak: int,
    avg_error: float,
) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO endless_scores (player_id, nickname, score, streak, avg_error, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (player_id, nickname, score, streak, avg_error, now_iso),
        )
        conn.commit()


def get_endless_leaderboard(limit: int = 15) -> list[dict[str, Any]]:
    capped = max(1, min(limit, 50))
    with get_connection() as conn:
        # Keep best score per player_id so one player does not flood the board
        rows = conn.execute(
            """
            SELECT nickname, score, streak, avg_error, created_at
            FROM (
                SELECT
                    nickname,
                    score,
                    streak,
                    avg_error,
                    created_at,
                    ROW_NUMBER() OVER (
                        PARTITION BY player_id
                        ORDER BY score DESC, avg_error ASC, created_at ASC
                    ) AS rn
                FROM endless_scores
            )
            WHERE rn = 1
            ORDER BY score DESC, avg_error ASC, created_at ASC
            LIMIT ?
            """,
            (capped,),
        ).fetchall()
        return [dict(r) for r in rows]
