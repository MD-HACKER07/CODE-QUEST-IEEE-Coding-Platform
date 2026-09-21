# CODE QUEST — Event-Day Runbook & Deployment

## Deployment target

Oracle Cloud VM `llm-cybersec` — `130.210.43.50` (Oracle Linux 9, **ARM64**, 2 vCPU, 10.9 GB RAM).
SSH: `opc@130.210.43.50` with `ssh-key-2026-09-17.key`.

**Port allocation (this host is shared with CyberRange OS):**

| Service            | Host port | Notes                                   |
|--------------------|-----------|-----------------------------------------|
| CyberRange web     | 3000      | existing — **do not touch**             |
| CyberRange API     | 8080      | existing — **do not touch**             |
| CODE QUEST frontend| **8090**  | new                                     |
| CODE QUEST API     | **8091**  | new                                     |
| CODE QUEST Postgres| internal  | not published                           |
| CODE QUEST Redis   | internal  | not published                           |

Public URLs after deploy:
- Web: `http://130.210.43.50:8090`
- API: `http://130.210.43.50:8091`

## One-time server setup

1. **Open the new ports in the Oracle NSG** `ig-quick-action-NSG`
   (Console → Networking → instance VNIC → NSG → add ingress rules):
   - TCP 8090 from 0.0.0.0/0
   - TCP 8091 from 0.0.0.0/0

2. Clone the repo and configure secrets:
   ```bash
   git clone https://github.com/MD-HACKER07/CODE-QUEST-IEEE-Coding-Platform.git
   cd CODE-QUEST-IEEE-Coding-Platform
   cp .env.deploy .env
   # EDIT .env: set a strong POSTGRES_PASSWORD and a 32+ byte JWT_SECRET.
   nano .env
   ```

3. Build the judge sandbox images (ARM64 built locally on the server):
   ```bash
   bash judge/sandboxes/build-images.sh
   ```

4. Bring the stack up:
   ```bash
   sudo docker compose -f docker-compose.deploy.yml up -d --build
   ```

5. Seed an admin + demo contest:
   ```bash
   sudo docker compose -f docker-compose.deploy.yml exec backend /app/codequest seed
   ```
   Default logins (change immediately after first login):
   - admin / admin12345 (contest_admin)
   - player / player12345 (participant)

## Manage the stack

```bash
sudo docker compose -f docker-compose.deploy.yml ps
sudo docker compose -f docker-compose.deploy.yml logs -f backend
sudo docker compose -f docker-compose.deploy.yml logs -f judge
sudo docker compose -f docker-compose.deploy.yml restart backend
sudo docker compose -f docker-compose.deploy.yml down          # stop
```

## Scaling for 500 concurrent participants

- The judge worker pool size is `JUDGE_CONCURRENCY` (default 12 on this 2-vCPU box).
  Submissions queue in Redis; participants see `PENDING`/`RUNNING`, never a false failure.
- On a 2-vCPU host keep `JUDGE_CONCURRENCY` at 8–12; each sandbox run is CPU-bound.
  For a real 500-user load test, prefer a larger judge host or a second judge
  container (scale it: `docker compose ... up -d --scale judge=2`).
- Postgres pool is capped at 40 connections in the backend.

## Event-day timeline (from requirements §25)

1. **T-24h** — Freeze config; run a full end-to-end rehearsal (register → submit → judge → leaderboard).
2. **T-12h** — Back up DB + `.env`:
   ```bash
   sudo docker compose -f docker-compose.deploy.yml exec postgres \
     pg_dump -U codequest codequest > backup_$(date +%F).sql
   ```
3. **T-2h** — Confirm all containers `Up`, judge images present (`docker images | grep sandbox`).
4. **T-30m** — Run one test submission per language (Python, C++, Java) via the UI.
5. **T-15m** — Verify accounts and contest visibility; contest still in `READY`.
6. **T-0** — Admin console → set state `LIVE`.
7. **During** — Watch the admin Live Monitor (queue depth, pending/running). Watch judge logs.
8. **Systemic issue** — Admin → `PAUSED` (blocks submissions; the authoritative clock
   subtracts pause time). Broadcast an announcement.
9. **T+end** — Admin → `ENDED`, let the queue drain, then → Finalize (recomputes all scores).
10. **Post-event** — Export CSV (`/admin/contests/{id}/results.csv`), back up logs, publish results after review.

## Failure & recovery (requirements §19)

| Scenario | Behavior |
|---|---|
| Judge worker crash | Job stays in Redis / re-picked; participant sees Processing. Restart: `docker compose ... restart judge`. |
| Queue grows | Live Monitor shows depth; scale judge or raise concurrency. |
| Participant disconnect | All state is server-side; on reconnect it restores from the API. |
| Browser refresh | Coins/unlocks/score reload from server. |
| DB outage | Submissions fail safely (503) rather than being accepted unverified. |
| Contest pause | Admin blocks submissions; clock compensates. |

## Security posture (do not weaken)

- Untrusted code runs only inside disposable containers: `--network none --read-only
  --cap-drop ALL --security-opt no-new-privileges --pids-limit --memory --cpus`.
- Hidden test cases never leave the backend/judge.
- Server is the source of truth for time, score, coins, unlocks, power-ups.
- Integrity/proctor events are logged for **review only**, never auto-disqualification.
