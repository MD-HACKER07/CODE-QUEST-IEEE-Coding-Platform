# CODE QUEST — IEEE Coding Platform

A gamified, proctored, one-day coding contest platform.

- **Frontend:** Next.js (App Router, TypeScript, Tailwind, Monaco editor)
- **Backend API:** Go (chi router, JWT auth, server-authoritative contest engine)
- **Judge:** Go worker pool + Redis queue + disposable, network-isolated Docker containers
- **Database:** PostgreSQL
- **Cache / Queue / Realtime fan-out:** Redis
- **Realtime:** Server-Sent Events (timer, leaderboard, announcements)

> Built against `CODE_QUEST_Technical_Requirements_v1_0.txt`.

---

## Architecture

```
                 ┌─────────────┐        SSE / REST        ┌──────────────┐
   Participant ─▶ │  Next.js    │ ───────────────────────▶ │  Go API      │
   Browser        │  frontend   │                          │  (backend)   │
   (proctored)    └─────────────┘                          └──────┬───────┘
                                                                   │
                              ┌────────────────────────────────────┼───────────────┐
                              ▼                    ▼                ▼               ▼
                        ┌──────────┐        ┌────────────┐   ┌────────────┐  ┌──────────┐
                        │ Postgres │        │   Redis     │   │ Scoring /  │  │  Audit / │
                        │          │        │ queue+cache │   │ Leaderboard│  │  Proctor │
                        └──────────┘        └─────┬───────┘   └────────────┘  └──────────┘
                                                  │ submission jobs
                                                  ▼
                                           ┌────────────┐   spawns   ┌──────────────────┐
                                           │  Judge     │ ─────────▶ │ disposable Docker │
                                           │  workers   │            │ sandbox (no net,  │
                                           │  (Go)      │            │ cpu/mem/time cap) │
                                           └────────────┘            └──────────────────┘
```

## Security model (read this)

Coding correctness is decided **only by the judge**. The server is the source of
truth for time, score, coins, unlocks and power-ups. The browser is never trusted.

**On "cheat-proof":** no browser-based platform can make cheating impossible. This
platform implements the achievable, industry-standard layers:

- **Deterrence:** enforced fullscreen, visible proctor warnings, published AI policy.
- **Detection (server-logged):** tab-switch / window-blur, fullscreen exit, copy &
  paste events, large-paste heuristics, devtools-open heuristic, rapid submission
  patterns, and post-contest code-similarity flags.
- **Review, not auto-punish:** every signal is an *integrity event* stored server-side
  for organizer review. Per the requirements, suspicion alone never auto-disqualifies.

What browsers cannot see (be honest with participants): a second device, a phone, a
person in the room, or a desktop AI copilot. For high-stakes runs, pair this with
in-room invigilation and/or a locked-down kiosk browser.

## Quick start (local, Docker)

Requires Docker Desktop (or Docker Engine on Linux).

```bash
cp .env.example .env
docker compose up --build
```

- Frontend: http://localhost:3000
- API:      http://localhost:8080
- Postgres: localhost:5432
- Redis:    localhost:6379

Seed an admin + demo contest:

```bash
docker compose exec backend /app/codequest seed
```

See `RUNBOOK.md` for the event-day procedure.
