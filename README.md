# EWE School Management System

A single-school, multi-campus school management system.

- **Frontend:** Next.js 16 (React 19), deployed on **Vercel**
- **Backend:** Express 5 + Prisma 7 + PostgreSQL (Neon), deployed on **Render**
- **Realtime:** Socket.io (live updates on create/update/delete)
- **File storage:** Cloudinary
- **Repo:** https://github.com/Abdulghaffar39/School_Management (private)

---

## 1. Live URLs

| Service | URL |
|---|---|
| Frontend (Vercel) | https://school-management-beta-smoky.vercel.app |
| Backend API (Render) | https://school-management-backend-9fyx.onrender.com |
| Backend health check | `GET /api/...` any route returns `{"success":false,"error":{"message":"Not found."}}` for unknown paths — that's normal, it means the server is up |

> Render's free instance spins down after ~15 min of inactivity. The first request after a period of idleness can take 30–50 seconds to respond while it wakes up.

---

## 2. Project structure

```
School_Management/
├── backend/            Express API — see backend/AGENTS.md / CLAUDE.md
│   ├── src/            routes, controllers, services, middleware
│   ├── prisma/         schema.prisma, migrations/, seed.js, one-off scripts
│   └── .env            local secrets (never committed)
├── frontend/            Next.js app — see frontend/AGENTS.md / CLAUDE.md
│   ├── src/app/          pages (App Router)
│   ├── src/components/
│   └── src/lib/          api-client.ts (fetch wrapper), auth.ts, export.ts
├── PROJECT_RULES.md    permanent architecture/security/coding rules
└── README.md            this file
```

---

## 3. Local development

```bash
npm install                # root — installs concurrently
cd backend && npm install
cd ../frontend && npm install
```

Copy `backend/.env.example` to `backend/.env` and fill in real values (see §4).
Frontend needs `frontend/.env.local` with:

```
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

Then from the repo root:

```bash
npm run dev     # runs backend (nodemon) + frontend (next dev) together
```

Backend: http://localhost:5000 · Frontend: http://localhost:3000

---

## 4. Environment variables

Full reference with comments: `backend/.env.example`.

| Variable | Used by | Notes |
|---|---|---|
| `DATABASE_URL` | backend runtime | Neon **pooled** connection string |
| `DIRECT_URL` | backend migrations | Neon **direct** (unpooled) connection string |
| `JWT_ACCESS_SECRET` | backend | random secret, `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CORS_ORIGIN` | backend | must exactly match the deployed frontend origin(s), comma-separated, no trailing slash |
| `CLOUDINARY_*` | backend | file uploads |
| `SEED_SUPER_ADMIN_EMAIL` / `_PASSWORD` | `prisma/seed.js` | must be a syntactically valid email or the seed script's env validation rejects it |
| `BREVO_API_KEY` | backend, `mailer.service.js` | welcome-email delivery — see §7's note on why this is an HTTP API, not SMTP |
| `SMTP_FROM_EMAIL` / `SMTP_FROM_NAME` | backend, `mailer.service.js` | the "from" identity on outgoing emails (must be a **verified sender** in Brevo) — named `SMTP_*` for historical reasons, no SMTP involved anymore |
| `NEXT_PUBLIC_API_URL` | frontend (build-time) | **production: `/api` (relative, same-origin)** — see the proxy note below. Dev: `http://localhost:5000/api` |

⚠️ **`NEXT_PUBLIC_*` variables are baked into the Next.js build at build time.** Changing one in Vercel's dashboard does nothing until you trigger a new deployment (push a commit, or use Vercel's "Redeploy" button).

**Why `/api` in production instead of the absolute Render URL?** The frontend `next.config.ts` rewrites every `/api/*` request to the backend (`BACKEND_ORIGIN`, defaulting to the Render URL). The browser therefore only ever talks to the frontend origin, which makes the auth cookies set by the backend **first-party** instead of third-party. iOS Safari blocks third-party cookies by default — with the old absolute URL, login "succeeded" but Safari dropped the session cookies, so the next request 401'd and the app hard-redirected back to `/login`. Same-origin proxying fixes that for all browsers and private browsing.

---

## 5. Deployment

### Backend — Render
- Root directory: `backend`
- Build command: `npm install && npx prisma generate`
- Start command (normal): `npx prisma migrate deploy && npm start`
- Auto-deploys on every push to `master` (GitHub integration)
- Env vars are set in Render → service → **Environment** tab

### Frontend — Vercel
- Root directory: `frontend`
- Framework: Next.js (auto-detected)
- Auto-deploys on every push to `master`
- Env vars are set in Vercel → project → **Settings → Environment Variables** — remember §4's warning about redeploying after changing `NEXT_PUBLIC_API_URL`

### After changing `CORS_ORIGIN` or `NEXT_PUBLIC_API_URL`
Both sides must agree: Render's `CORS_ORIGIN` must list the exact Vercel URL, and Vercel's `NEXT_PUBLIC_API_URL` must be `/api` (production; the rewrite in `frontend/next.config.ts` forwards to the backend). A mismatch shows up as either a browser CORS error or `Cannot POST /...` (missing `/api`) on login.

### API proxying (production)
`frontend/next.config.ts` rewrites `/api/:path*` → `<BACKEND_ORIGIN>/api/:path*`, with `BACKEND_ORIGIN` defaulting to the Render URL. This makes the API same-origin so auth cookies are first-party (required on iOS Safari). You only need to set `BACKEND_ORIGIN` if the backend ever moves to a different URL.

---

## 6. Database (Neon Postgres)

- Managed via Prisma migrations in `backend/prisma/migrations/`.
- **Never** hand-edit the production schema — always add a migration locally (`npx prisma migrate dev`) and let `migrate deploy` apply it in production.
- If a deploy ever fails with `P3018` (migration already exists) or `P3009` (failed migration blocking new ones), the `_prisma_migrations` tracking table is out of sync with the real schema — usually from two deploys racing each other. Fix: run `node prisma/fix-migrations-and-cleanup.js` once via the Render start-command trick below, then revert the start command.

### One-off scripts in `backend/prisma/`
| Script | Purpose |
|---|---|
| `seed.js` | Seeds demo data: roles, permissions, campuses, grades, 8 teachers, students, one demo login per role. Run via `npm run seed`. |
| `cleanup-data.js` | **Destructive.** Deletes every business record (students, teachers, campuses, fees, attendance, messages, files, logs, etc.) but keeps the RBAC scaffolding and exactly one super-admin user (`KEEP_USER_EMAIL` constant at the top of the file, currently `admin@ewe.edu`). |
| `fix-migrations-and-cleanup.js` | Repairs a corrupted `_prisma_migrations` table (see above), then runs `cleanup-data.js`. |

**How to run a one-off script against production** (no paid Render Shell needed): temporarily change Render's **Start Command** to `node prisma/<script>.js && npm start`, save (triggers a deploy that runs it once), watch the deploy logs, then change the Start Command back to `npx prisma migrate deploy && npm start` and save again.

### Current super-admin login
```
Email:    admin@ewe.edu
Password: set in Render → Environment → SEED_SUPER_ADMIN_PASSWORD (not repeated here — check the dashboard)
```
The database was wiped clean of demo data on 2026-09-03 — this is the only account guaranteed to exist. Everything else (campuses, classes, teachers, students) needs to be created fresh, either through the UI or a bulk import (see §7).

---

## 7. Bulk data import from Excel

There is currently **no built-in "Import from Excel" feature in the app itself** — data entry is one record at a time via the UI (`Add Student`, `Add Teacher`, etc.), and the only Excel/CSV-related code (`frontend/src/lib/export.ts`) is for *exporting* reports, not importing.

To bulk-load data from a spreadsheet today, hand the `.xlsx`/`.csv` file to whoever is doing the import (human or AI assistant) — the process is:

1. Read the file and match its columns to the fields below.
2. Look up reference IDs by name (Campus, Class/Section, Department, Role) — these must already exist in the database, or be created first.
3. Insert via a one-off script (same pattern as §6), or via the `POST /api/students` / `POST /api/teachers` API one row at a time.
4. Verify counts and a few sample records.

### Student columns
| Column | Required | Notes |
|---|---|---|
| Name | ✅ | |
| Gender | ✅ | `MALE` / `FEMALE` |
| Date of Birth | optional | |
| Campus | ✅ | by name — must exist |
| Grade/Class | ✅ | by name — must exist |
| Section | ✅ | |
| Roll No | optional | |
| Guardian Name | recommended | |
| Guardian Phone | recommended | |
| Guardian Email | optional | |
| Student Contact/Email | optional | |

### Teacher columns
| Column | Required | Notes |
|---|---|---|
| Name | ✅ | |
| Gender | ✅ | `MALE` / `FEMALE` |
| Department | ✅ | by name — must exist |
| Campus | ✅ | by name — must exist |
| Joining Date | optional | |
| Contact/Email | recommended | |
| Subjects | optional | comma-separated |
| Salary Amount | optional | |

Exact validation rules live in `backend/src/validators/student.validator.js` and `teacher.validator.js` — check those if a column's format is unclear.

---

## 8. Known gotchas (learned the hard way)

- **Vercel Security Checkpoint**: automated tools (`curl`, scripts) hitting the frontend from a datacenter IP can get a JS bot-challenge page instead of the real site. Real browsers pass through invisibly — this is not a deployment bug.
- **Cookies are `SameSite=None; Secure` in production** but `Lax` in local dev — see `backend/src/utils/cookies.js`. Production no longer relies on cross-origin cookies: the frontend proxies `/api/*` to the backend (see §5), so the cookies are first-party and immune to iOS Safari's third-party-cookie blocking (which previously bounced iPhone users back to the login page after signing in).
- **Concurrent deploys can corrupt Render's migration tracking** — avoid triggering a manual deploy while an auto-deploy from a just-pushed commit is still running.
- **Outbound SMTP from Render is unreliable** — a real production incident: welcome emails were configured correctly (valid Gmail host/port/app-password) but every send hung until nodemailer's ~2min default timeout, and `student.service.js`/`teacher.service.js` were `await`-ing that send inside the request handler, so **adding a student took over 2 minutes**. Fixed by (a) never awaiting the email send in the request path (fire-and-forget with its own try/catch) and (b) switching delivery to Brevo's HTTPS API (§4) instead of SMTP sockets, which cloud PaaS egress handles far more reliably than raw SMTP.

---

## 9. Project rules

See `PROJECT_RULES.md` for the full set of architecture, security, and coding conventions this project follows (multi-campus isolation, RBAC, validation layering, etc.). AI assistants working on this repo should read it first.
