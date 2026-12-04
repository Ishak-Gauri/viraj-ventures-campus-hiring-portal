# AI-Enabled Campus Recruitment & Assessment

Next.js 15 (App Router, TypeScript) · PostgreSQL + Prisma · OpenAI (ChatGPT) API · Tailwind CSS v4

Built from the SRD v1.0 (2 Dec 2026). It covers the full MVP, plus AI question generation, bulk question approval, exports and drive analytics.

---

## 1. Run it in VS Code

### Prerequisites
- **Node.js 20.11+** (22 LTS recommended)
- **PostgreSQL 14+** running locally (or any reachable Postgres)
- An **OpenAI API key** (optional for local work; without it, written answers go to the human review queue)

### Steps
```bash
# 1. open the folder in VS Code, then in the terminal:
npm install

# 2. create your env file
cp .env.example .env
#    → set AUTH_SECRET / CANDIDATE_SECRET (openssl rand -base64 48)
#    → set DATABASE_URL / DIRECT_URL to your local Postgres
#    → set OPENAI_API_KEY and SUPPORT_EMAIL / SUPPORT_PHONE (shown to candidates)

# 3. create the database schema + seed an admin and a demo drive
createdb recruit                # or create it in pgAdmin
npm run db:migrate -- --name init
npm run db:seed

# 4. run web + worker together
npm run dev:all
```

You can also use **Terminal → Run Task… → "Run app + worker"**, or debug with **Run and Debug → "App + Worker (debug)"**. Both are set up in `.vscode/`.

| URL | What |
|---|---|
| http://localhost:3000 | Candidate portal (open drives) |
| http://localhost:3000/drive/demo-drive | Demo drive: register and take the test |
| http://localhost:3000/admin | Staff console (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`) |

> **The worker must be running.** It scores submissions, runs AI evaluation and auto-submits attempts whose timer ran out.

Useful tasks: `npm run typecheck`, `npm test` (scoring and randomization unit tests), `npx prisma studio`.

---

## 2. Architecture

```
Browser ──► Nginx ──► Next.js (PM2 cluster, N processes, stateless)
                          │  Prisma (connection_limit per process)
                          ▼
                      PgBouncer (transaction pooling)  ──►  PostgreSQL
                          ▲
Worker processes ─────────┘  (Postgres job queue: FOR UPDATE SKIP LOCKED)
   ├─ attempt.score      deterministic objective scoring
   ├─ answer.evaluate    OpenAI rubric evaluation (concurrency-limited, retries)
   ├─ attempt.aggregate  totals, sections, recommendation
   └─ timer sweep        server-side auto-submit at expiry
```

There is no Redis. The job queue lives in Postgres, so there is one less service to run and keep backed up.

### Key folders
```
prisma/schema.prisma           data model (SRD §10)
src/lib/attempt-service.ts     start / autosave / submit (the hot path)
src/lib/scoring.ts             pure, unit-tested scoring + qualification rules
src/lib/randomize.ts           seeded, reproducible question-set builder
src/lib/ai/                    OpenAI client, question generation, answer evaluation
src/lib/evaluation-service.ts  scoring pipeline used by the worker
src/worker/index.ts            background worker
src/app/drive, src/app/assessment   candidate portal + exam UI
src/app/console/…              staff console (admin, HR, evaluator)
src/app/api/…                  candidate APIs, AI generation, CSV export, health
```

---

## 3. How it handles 20,000 concurrent candidates

| Concern | Design |
|---|---|
| **DB connections** | Prisma pool per process (`connection_limit`) → **PgBouncer transaction pooling** → ~60 real Postgres connections, whatever the number of app processes. |
| **Autosave** | Batched, debounced on the client (objective 0.3 s, text 2.5 s, plus on navigation). Each item is **one conditional `UPDATE` by primary key**. It checks session, state, timer and sequence number in SQL, with no extra reads. |
| **Exam navigation** | All questions load once. Next/Previous/palette work client-side with no server round-trips. |
| **"Start" spike** | Question pools are cached in memory per process for 60 s (`loadBlueprint`). Start is one row-locked transaction plus a `createMany`. |
| **Timer** | Server-authoritative `expiresAt`. The client corrects for clock offset. The worker auto-submits expired attempts even if the browser is gone. |
| **AI latency/cost** | Fully asynchronous after submit. `OPENAI_CONCURRENCY` caps calls per worker. Retries use exponential backoff, and after the last retry the answer goes to the human review queue. |
| **Duplicate submissions** | `UPDATE … WHERE state='IN_PROGRESS' RETURNING` runs once, and scoring jobs are de-duplicated. |
| **Network drops** | Unsent answers are kept in `localStorage`, retried with backoff, flushed via `sendBeacon` on page close, and restored after a refresh. |
| **Horizontal scale** | The web tier is stateless (JWT cookies), so you add PM2 instances or servers behind Nginx. You can run any number of workers. |

### Rough sizing for 20k concurrent
- **Load**: about 1,000–1,500 autosave requests/s at peak, plus about 300 starts/s if everyone logs in within ~1 minute.
- **App**: 2 × 8 vCPU servers (or 1 × 16 vCPU) running PM2 `instances: "max"`.
- **Postgres**: dedicated 8 vCPU / 32 GB RAM / NVMe. Set `shared_buffers≈8GB`, `effective_cache_size≈24GB`, `max_connections=200`.
- **PgBouncer**: `default_pool_size` ≈ 2–4 × Postgres cores (60 is a good start) and `max_client_conn` ≥ total app processes × `connection_limit`.
- **OS/Nginx**: raise file limits and `worker_connections`.

---

## 4. Deploy (GitHub Actions → dev server)

Nothing deploy-related lives on the server. The flow:

1. Push your work to **`dev`** → CI runs build + tests (no deploy).
2. Open a pull request **`dev` → `main`** and merge it when CI is green.
3. The push to **`main`** runs CI again and, if it passes, GitHub SSHes into the server and deploys:
   `git checkout main` → `npm ci` → `prisma migrate deploy` → `npm run build` → `pm2 restart`.

Server: `/home/dev/devexam.viraajventures.com`, PM2 app `dev.devexam.viraajventures.com` (one process,
`npm start`, port 4044, the worker runs inside it via `RUN_WORKER_IN_APP=true`), site
https://devexam.viraajventures.com. The `.env` file lives only on the server.

GitHub → Settings → Secrets and variables → Actions needs: `DEV_SSH_HOST`, `DEV_SSH_USER`,
`DEV_SSH_KEY` (private key), `DEV_SSH_PORT`.

---

## 4b. AI cost controls

Where OpenAI money is spent: **question generation** (only when an admin clicks Generate) and
**marking written answers** (one call per written answer). Tests themselves never call the AI —
questions come from the role banks, and MCQs are marked by plain code.

- **Usage ledger** — every OpenAI call is stored in `AiUsage` (task, model, input / cached / output
  tokens, cost from list prices, duration, gateway cache status). Blocked and avoided calls too.
  **Console → AI usage & cost** (System Admin only) shows today/month spend, cost per task and model,
  and the calls avoided. Prices live in `src/lib/ai/pricing.ts` (override with `AI_PRICING_JSON`).
- **Budgets** — Settings → AI → daily / monthly budget in USD. Checked before every call inside a
  Postgres advisory lock, so parallel requests cannot overshoot. Generation then returns HTTP 429;
  a written answer goes to the human Review queue instead of being retried.
- **Duplicate guard** — each generation request gets a SHA-256 fingerprint; the same request cannot
  run twice at once (double clicks / two admins) → HTTP 409.
- **Bank first** — “Fill this section with AI” first adds matching approved questions from the role
  bank (same topic, type, marks, difficulty) and asks the AI only for the rest.
- **Fewer tokens** — blank answers are scored 0 without AI; written answers are capped at about
  twice the word limit; evaluation output is capped at 1,000 tokens and kept brief; prompts put the long, stable
  part (document, rules) first so OpenAI's automatic prompt caching bills it at the cached rate.
- **Cloudflare AI Gateway (optional)** — set `AI_GATEWAY_URL` (and `CF_AIG_TOKEN` for an
  authenticated gateway). Requests send `cf-aig-skip-cache: true` (generation must vary, answers are
  per candidate) and, for answer marking, `cf-aig-collect-log-payload: false` so candidate answers
  are not stored in Cloudflare logs. Use the gateway for analytics and rate limits, not caching.

Friendly URLs: `/admin/drives`, `/admin/drives/:id`, `/admin/drives/:id/candidates`,
`/admin/question-bank`, `/admin/analytics`, `/admin/ai-usage`, `/admin/attempts/:attemptId/report`,
`/drive/:code/register`, `/drive/:code/registered`, `/assessment/instructions`, `/candidate/dashboard`
redirect to the existing pages.

---

## 5. Roles

| Role | Can |
|---|---|
| System Admin | Everything, including users and the audit log |
| Assessment Admin | Drives, assessments, question bank, AI generator, preview/publish |
| HR / Recruiter | Dashboard, candidates, reports, review scores, final decisions, CSV export |
| Evaluator | Review queue only. Answers are **anonymized** (no candidate identity). |

---

## 6. SRD coverage

| SRD | Where |
|---|---|
| §5.1 Candidate portal: registration, eligibility, duplicates, instructions, timer, question types, palette, review, autosave/recovery, submit | `src/app/drive`, `src/app/assessment`, `src/app/api/candidate`, `src/app/api/attempt` |
| §5.2 Drives & assessments: states, validation, versioning | `console/drives`, `console/assessments` (publish checklist, copy-on-write versions) |
| §5.3 Question bank: metadata, keys, rubrics, versions, safe archive | `console/questions` |
| §5.4 AI question generation: drafts only, duplicate/bias flags, model metadata | `console/generate`, `lib/ai/generate-questions.ts` |
| §5.5 Randomization & blueprint: difficulty mix, option shuffle, persisted sets, preview variants | `lib/randomize.ts`, `assessments/[id]/preview` |
| §5.6–5.9 Objective/AI scoring, human override, qualification | `lib/scoring.ts`, `lib/ai/evaluate-answer.ts`, `console/review` |
| §5.10, §7 HR portal, candidate & drive reports, CSV export | `console/candidates`, `console/reports`, `api/export/candidates` |
| §6 AI governance: rubric-bound, no identifiers sent, prompt-injection guard, confidence threshold, QA sampling, model/prompt versions stored, manual fallback | `lib/ai/evaluate-answer.ts`, `lib/evaluation-service.ts` |
| §9.3 Security: HTTPS headers, RBAC, bcrypt, CSRF-safe server actions, no keys sent to candidates, audit | `next.config.ts`, `lib/permissions.ts`, `lib/audit.ts` |

**Deferred to Phase 2, as the SRD marks them:** OTP/email verification, MFA, rate limiting (the Nginx snippet is included and commented out), bulk CSV import, proctoring and SSO.

### Decisions I made where the SRD leaves them open (§14), all easy to change
- **Login:** register, or resume with roll number + email. Resuming on a new device locks the old session.
- **Attempts:** one attempt per candidate per drive.
- **Timer:** starts on "Start" and is capped at the drive's closing time.
- **Grace period:** autosaves arriving up to `SUBMIT_GRACE_SECONDS` (default 10 s) after expiry are still accepted.
- **Multiple choice:** all-or-nothing scoring. **Negative marking** applies to wrong objective answers only. Scores round to 2 decimals, and subjective scores use 0.25 steps.
- **Qualification:** Qualified at or above the pass %, *and* every section cut-off met. Conditionally Selected falls between the conditional % and the pass %. Rejected is only ever set by HR.

The privacy notice at `/privacy` is draft text and needs Legal/HR approval before go-live.
