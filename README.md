# HALVE — Daily Precision Slicing Game

A tactile, minimalist precision geometry game built for the web (desktop & mobile) with a **Daily 5-Round Global Challenge**, **Endless Arcade Mode**, **Dual Visual Themes** (*Bauhaus Warm Paper* & *Dark Neon Glass*), **Web Audio ASMR synthesis**, and a **FastAPI + SQLite** global leaderboard backend.

## Features

- **Exact Polygon Slicing Engine**: Custom half-plane polygon splitting algorithm supporting convex polygons, arbitrary concave silhouettes, inner cutouts (holes), and 2-cut 3-way splits with exact area conservation and visual-center label placement.
- **Daily 5-Round Challenge**: Deterministic UTC-seeded puzzles worldwide every day:
  1. Asymmetric Convex (`50% / 50%`)
  2. Architectural Concave Optical Illusion (`50% / 50%`)
  3. Ratio Twist (`33% / 67%` or `25% / 75%`)
  4. Hollow Core Cutout (`50% / 50%` ignoring the inner void)
  5. Triple Split (`2 cuts · 33% / 33% / 33%`)
- **Viral Share Card**: One-click Wordle-style accuracy breakdown with global daily percentile.
- **Endless Mode**: 3 hearts, escalating combo multiplier, heart recovery on `PERFECT` slices, and global leaderboard.
- **Dual Themes**: Instant switch between *Warm Paper* (default) and *Neon Glass*.

## Local Development

### Frontend (`web/`)
```bash
cd web
npm install
npm run test:geometry
npm run dev
```

### Backend (`server/`)
```bash
cd server
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8010
```

## Production Build

```bash
cd web && npm run build
cd ../server && uvicorn main:app --host 0.0.0.0 --port 8010
```
