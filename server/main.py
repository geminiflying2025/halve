from __future__ import annotations

import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from db import (
    compute_daily_stats,
    get_endless_leaderboard,
    init_db,
    insert_endless_score,
    upsert_daily_run,
)

DAY_KEY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
PLAYER_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{4,64}$")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="HALVE API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class DailySubmitRequest(BaseModel):
    day_key: str
    player_id: str
    avg_error: float = Field(ge=0.0, le=100.0)
    total_score: int = Field(ge=0, le=5000)
    round_errors: list[float] = Field(min_length=1, max_length=10)

    @field_validator("day_key")
    @classmethod
    def check_day_key(cls, v: str) -> str:
        if not DAY_KEY_RE.match(v):
            raise ValueError("Invalid day_key format (expected YYYY-MM-DD)")
        return v

    @field_validator("player_id")
    @classmethod
    def check_player_id(cls, v: str) -> str:
        if not PLAYER_ID_RE.match(v):
            raise ValueError("Invalid player_id")
        return v


class EndlessSubmitRequest(BaseModel):
    player_id: str
    nickname: str = Field(min_length=1, max_length=24)
    score: int = Field(ge=0, le=500000)
    streak: int = Field(ge=0, le=1000)
    avg_error: float = Field(ge=0.0, le=100.0)

    @field_validator("player_id")
    @classmethod
    def check_player_id(cls, v: str) -> str:
        if not PLAYER_ID_RE.match(v):
            raise ValueError("Invalid player_id")
        return v

    @field_validator("nickname")
    @classmethod
    def clean_nickname(cls, v: str) -> str:
        cleaned = re.sub(r"\s+", " ", v).strip()[:18]
        return cleaned or "Anonymous"


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "halve"}


@app.post("/api/daily/submit")
def submit_daily(payload: DailySubmitRequest):
    return upsert_daily_run(
        day_key=payload.day_key,
        player_id=payload.player_id,
        avg_error=round(payload.avg_error, 2),
        total_score=payload.total_score,
        round_errors=[round(max(0.0, min(100.0, e)), 2) for e in payload.round_errors],
    )


@app.get("/api/daily/stats")
def daily_stats(
    day_key: str = Query(...),
    avg_error: float | None = Query(default=None, ge=0.0, le=100.0),
):
    if not DAY_KEY_RE.match(day_key):
        raise HTTPException(status_code=400, detail="Invalid day_key format")
    return compute_daily_stats(day_key, avg_error)


@app.post("/api/endless/submit")
def submit_endless(payload: EndlessSubmitRequest):
    insert_endless_score(
        player_id=payload.player_id,
        nickname=payload.nickname,
        score=payload.score,
        streak=payload.streak,
        avg_error=round(payload.avg_error, 2),
    )
    return {"ok": True}


@app.get("/api/endless/leaderboard")
def endless_leaderboard(limit: int = Query(default=15, ge=1, le=50)):
    return {"entries": get_endless_leaderboard(limit)}


# Serve built Vite frontend if web/dist exists
DIST_DIR = Path(__file__).resolve().parent.parent / "web" / "dist"
if DIST_DIR.is_dir():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = (DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(DIST_DIR.resolve())):
            return FileResponse(str(candidate))
        return FileResponse(str(DIST_DIR / "index.html"))
