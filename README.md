# Momentum

Internal project management platform — a unified Linear + Zoho replacement built for E2E Networks teams.

## What it does

- **Issues & Epics** — create tasks, link them to epics, set priority, status, assignee, due date, estimate, labels
- **Kanban board** — drag-and-drop columns per status with real-time updates over WebSockets
- **My Tasks** — personal view of everything assigned to you, grouped by status with swimlane layout
- **Triage** — inbox for tasks that land without an owner (State C) or without an epic (State B); routed to the right person from one place
- **Projects & Sprints** — group issues into projects, plan work in time-boxed sprints
- **Notifications** — real-time inbox with Gmail-style task threading; mark-as-read with blue double-tick receipts
- **Teams & Members** — role-based access (Owner / Admin / Member) with invite-by-email + OTP verification
- **Analytics** — burndown, velocity, and cycle-time charts per project
- **Saved Views** — pin custom filtered/sorted issue lists to the sidebar

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| State / Data | TanStack Query, Zustand, React Router v6 |
| UI primitives | Radix UI, lucide-react, dnd-kit |
| Backend | Django 5, Django REST Framework, Daphne (ASGI) |
| Real-time | Django Channels 4, channels-redis |
| Auth | JWT (simplejwt) + OTP email verification |
| Task queue | Celery 5, Celery Beat |
| Database | PostgreSQL 16 |
| Cache / Broker | Redis 7 |
| Web server | nginx (prod) |

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (includes Compose v2)
- Git

---

## Local setup

```bash
# 1. Clone
git clone <your-repo-url>
cd Momentum

# 2. Create your local env file
cp .env.example .env
# Open .env and fill in SECRET_KEY, RESEND_API_KEY, and anything else you need

# 3. Start everything
docker compose up --build
```

Services start on:

| Service | URL |
|---|---|
| Frontend (Vite) | http://localhost:3000 |
| Django API | http://localhost:8000 |
| Django admin | http://localhost:8000/admin |

The API container automatically runs `migrate` on startup. To seed an initial superuser:

```bash
docker compose exec api python manage.py createsuperuser
```

---

## Environment variables

Copy `.env.example` → `.env` and fill in each value. Required variables:

| Variable | Description |
|---|---|
| `SECRET_KEY` | Django secret key — generate with `python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"` |
| `POSTGRES_DB / USER / PASSWORD` | Database credentials (defaults work for local) |
| `REDIS_URL` | Redis connection string (default: `redis://redis:6379/0`) |
| `RESEND_API_KEY` | Email delivery — get from [resend.com](https://resend.com) |
| `RESEND_FROM_EMAIL` | Verified sender address in Resend |
| `GEMINI_API_KEY` | Google Gemini key for AI issue assistant (optional locally) |

See `.env.example` for the full list with descriptions.

---

## Common commands

```bash
# Start dev stack
docker compose up

# Run database migrations
docker compose exec api python manage.py migrate

# Create a new migration after model changes
docker compose exec api python manage.py makemigrations

# Open a Django shell
docker compose exec api python manage.py shell

# Run backend tests
docker compose exec api python manage.py test

# Tail logs
docker compose logs -f api
docker compose logs -f frontend

# Stop everything
docker compose down

# Full reset (wipes volumes / database)
docker compose down -v
```

---

## Project structure

```
Momentum/
├── client/                  # React + TypeScript frontend
│   ├── src/
│   │   ├── modules/         # Feature modules (issues, projects, triage, notifications, …)
│   │   ├── shared/          # Components, hooks, types, stores shared across modules
│   │   └── App.tsx
│   ├── Dockerfile           # Dev image
│   ├── Dockerfile.prod      # Production image (nginx static build)
│   └── vite.config.ts
│
├── server/                  # Django backend
│   ├── config/              # Settings (development / production), ASGI, Celery config
│   ├── issues/              # Issues, Epics, Labels, Attachments
│   ├── projects/            # Projects, Sprints, Saved Views
│   ├── users/               # User model, OTP auth, JWT
│   ├── organizations/       # Teams, Members, Roles
│   ├── notifications/       # Notification model, Celery tasks, WebSocket consumers
│   ├── analytics/           # Metrics endpoints
│   ├── realtime/            # Django Channels routing
│   └── requirements.txt
│
├── nginx/
│   └── nginx.conf           # Production reverse-proxy config
│
├── docker-compose.yml       # Local dev stack
├── docker-compose.prod.yml  # Production stack
├── .env.example             # Environment variable template
└── DEPLOY.md                # E2E Networks deployment guide
```

---

## Production deployment

Full step-by-step guide is in [DEPLOY.md](./DEPLOY.md). Short version:

```bash
# On your local machine — sync code to the server (excludes .env, node_modules)
rsync -avz --delete \
  --exclude '.env' --exclude 'node_modules' --exclude '__pycache__' \
  ./ root@164.52.217.99:/root/momentum/

# On the server
ssh root@164.52.217.99
cd /root/momentum
docker compose -f docker-compose.prod.yml up --build -d
```

The production stack runs nginx on port 80, which proxies `/api/` and `/ws/` to Daphne, and serves the React build as static files.

---

## Notes

- **OTP codes are never returned in API responses** — they are sent by email only
- **Triage rules**: a task appears in triage when `assignee_id` is null (State B/C) or has no epic. Assign it or link it to an epic to clear it from triage
- **WebSockets** are used for real-time board updates and notifications — handled by Django Channels via the `realtime` app
- The `.env` file is git-ignored; never commit it
