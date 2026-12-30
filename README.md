<div align="center">

![HomePilot — Household Finance](project-banner.svg)

<h3>Shared household finance, built for clarity and accuracy.</h3>

<p>
  Track bills, split expenses, record payments atomically, automate recurring schedules,<br />
  extract details from receipts, and stay on top of due dates — all in one shared workspace.
</p>

<p>
  <img src="https://img.shields.io/badge/Python-3.12%2B%20(CI%3A%203.14)-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.12+" />
  <img src="https://img.shields.io/badge/Django-5.1%20%E2%80%93%206.x-092E20?style=flat-square&logo=django&logoColor=white" alt="Django 5.1 to 6.x" />
  <img src="https://img.shields.io/badge/React-19%20%2B%20TypeScript-61DAFB?style=flat-square&logo=react&logoColor=0b1f2a" alt="React 19 + TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/PostgreSQL-Production-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Celery%20%2B%20Redis-Async%20Jobs-37814A?style=flat-square&logo=celery&logoColor=white" alt="Celery and Redis" />
</p>

<p>
  <a href="#quick-start">Quick Start</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#api-overview">API</a> ·
  <a href="#testing--ci">Testing</a> ·
  <a href="docs/household-workflows.md">Workflows</a> ·
  <a href="GUIDE.md">Full Guide</a>
</p>

</div>

---

## One bill, multiple people paying it

HomePilot gives every member of a household the same real-time view of **what’s due**, **who paid**, and **how much remains**.

| Household activity | Outstanding balance |
| :--- | ---: |
| Add a ₹2,400 electricity bill with a due date | **₹2,400.00** |
| Record a ₹900 payment via UPI | **₹1,500.00** |
| Another household member pays the remaining ₹1,500 | **₹0.00** |

> **Safe under concurrent updates:** On PostgreSQL, [`PaymentService`](apps/payments/services/payment_service.py) locks the bill row while recording a payment and recalculating the balance. API clients can also pass an `Idempotency-Key` UUID header to make retries safe, and owners can adjust or void entries with a full audit trail.

---

## Features

| Area | What you can do |
| :--- | :--- |
| **Shared Households** | Create or join households with Owner and Member roles, send in-app invitations (7-day expiry), revoke pending invites, rename homes, and transfer ownership. |
| **Bills & Document OCR** | Add bills manually or upload PDFs/images to review extracted fields ([extraction service](apps/bills/services/extraction.py)). Supports duplicate detection, bill linking, and optional Tesseract OCR. |
| **Payments, Splits & Reimbursements** | Record full or partial INR payments with receipt attachments, split bills equally or by custom shares (with deterministic paise rounding), and track reimbursements separately from provider balances. |
| **Recurring Schedules & Planner** | Automate fixed or variable recurring bills ([schedule service](apps/recurring/services/schedule_service.py)), link incoming invoices within 15 days, and plan monthly category budgets against your payday and time zone. |
| **Reminders & Notifications** | Schedule due-date reminders, snooze unsent alerts (never past the due date), and deliver notifications across **in-app inbox**, **email**, and **WhatsApp Business Cloud API** (sandboxed by default). |
| **Analytics & Audit Trail** | Track 6-month spending trends, next-7-day snapshots, CSV exports (gross, adjustments, net), and inspect every change through the household activity log. |
| **AI Household Assistant** | Ask questions about bills, balances, and spending trends through a conversational assistant with deterministic offline `mock` mode or live **Google Gemini** (`google-genai`). |
| **Modern React Workspace** | Responsive React 19 + TypeScript UI bundled by Vite (`frontend/`) with Overview dashboard, dark/light theme, collapsible sidebar, mobile quick-nav, and `Ctrl+K` / `Cmd+K` global search. Falls back cleanly to Django templates when the bundle isn’t built. |

> **Accounting convention:** All new bills, schedules, and payments use **INR** only (no assumed exchange rates). See [`docs/household-workflows.md`](docs/household-workflows.md) for reporting rules and split/reimbursement details.

---

## Architecture

HomePilot is structured as a **Django modular monolith** paired with a **React 19 + Vite** frontend.

```mermaid
flowchart LR
    U[Browser / Mobile] --> UI["React 19 SPA<br/>(Django template fallback)"]
    UI -->|"/api/v1/*"| API["Django + DRF"]
    API --> APPS["11 Modular Apps<br/>(accounts, households, bills,<br/>payments, recurring, reminders,<br/>documents, analytics, audit, ai, dashboard)"]
    APPS --> DB[("SQLite (dev) /<br/>PostgreSQL (prod)")]
    APPS --> CEL["Celery Worker & Beat<br/>(via Redis)"]
    APPS --> EXT["Tesseract OCR · Gemini API<br/>Email · WhatsApp Cloud API"]
```

### Repository layout

```text
HomePilot/
├── apps/                       # Domain modules
│   ├── accounts/               # Auth, profiles, password recovery
│   ├── ai/                     # Conversational assistant & spending insights
│   ├── analytics/              # Trends, summaries, CSV reports
│   ├── audit/                  # Household & bill audit history
│   ├── bills/                  # Bill CRUD, OCR/extraction, splits
│   ├── dashboard/              # Overview summary & web routes
│   ├── documents/              # Protected document library & downloads
│   ├── households/             # Households, roles, invitations
│   ├── payments/               # Atomic payments, adjustments, receipts
│   ├── recurring/              # Fixed & variable recurring schedules
│   └── reminders/              # Alerts, preferences, multi-channel delivery
├── config/                     # Settings (dev/prod), URLs, WSGI/ASGI, Celery
├── frontend/                   # React 19 + TypeScript + Vite workspace
│   └── src/                    # Overview, Bills, Upload, Planner, Insights, Assistant...
├── docs/                       # Household workflows & WhatsApp API setup guide
├── templates/ & static/        # Django fallback templates & compiled local assets
├── .github/workflows/          # CI checks across SQLite & PostgreSQL
├── GUIDE.md                    # Comprehensive reference guide
└── sample_dummy_bill.png       # Sample bill image for trying upload & extraction
```

---

## Quick Start

**Prerequisites:** Python **3.12+** (CI tests on **3.14**) and Node.js **22.12+** with `npm`.

The default `.env.example` uses **SQLite**, **inline Celery execution**, **console email**, and **offline mock AI/extraction** — so you can run HomePilot locally with zero external services.

### Windows (PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.lock
if (!(Test-Path .env)) { Copy-Item .env.example .env }

npm ci --prefix frontend
npm run build --prefix frontend

python manage.py migrate
# Optional — populate sample data in an empty database only:
# python manage.py seed_demo_data

python manage.py runserver
```

<details>
<summary><strong>macOS / Linux (bash)</strong></summary>

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.lock
[ -f .env ] || cp .env.example .env

npm ci --prefix frontend
npm run build --prefix frontend

python manage.py migrate
# Optional — populate sample data in an empty database only:
# python manage.py seed_demo_data

python manage.py runserver
```

</details>

Open **[http://127.0.0.1:8000/](http://127.0.0.1:8000/)** and create an account. If you ran `seed_demo_data`, see the [demo accounts](GUIDE.md#demo-accounts) section of the guide (sample data only).

### Frontend development

Run Vite in watch mode in a second terminal while Django runs:

```powershell
npm run dev --prefix frontend
```

Refresh the browser page to pick up changes. For production deployments, build the frontend before running `python manage.py collectstatic`.

If you edit root Tailwind styles or icons (`styles.css` / `tailwind.config.cjs`), rebuild local static assets with `npm ci` followed by `npm run build`.

---

## Configuration

Copy `.env.example` to `.env` and adjust as needed. Key settings:

| Variable | Default in `.env.example` | Purpose |
| :--- | :--- | :--- |
| `DB_ENGINE` | `django.db.backends.sqlite3` | Use `django.db.backends.postgresql` for staging/production and row-level locking tests. |
| `CELERY_TASK_ALWAYS_EAGER` | `True` | Set `False` in production to run jobs asynchronously via Redis. |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Redis broker URL for Celery worker and beat. |
| `BILL_EXTRACTION_BACKEND` | `mock` | `mock` (offline deterministic) or `gemini` (live Google Gemini). |
| `GEMINI_API_KEY` | *(empty)* | Required when using Gemini for extraction or assistant responses. |
| `TESSERACT_CMD` | *(auto-detected)* | Optional custom path to Tesseract OCR binary for image extraction. |
| `EMAIL_BACKEND` | `console.EmailBackend` | Prints emails (including password resets) to stdout in development. |
| `WHATSAPP_API_TOKEN` | *(empty)* | Meta Graph API token; leave blank for simulated sandbox logging. |

### Running background workers (production)

With PostgreSQL and Redis configured and `CELERY_TASK_ALWAYS_EAGER=False`, run the worker and scheduler in separate processes from the repo root:

```bash
celery -A config worker --loglevel=info
celery -A config beat --loglevel=info
```

Verify worker check-ins every five minutes in **Settings**. For WhatsApp integration details, see [`docs/WHATSAPP_BUSINESS_API_SETUP.md`](docs/WHATSAPP_BUSINESS_API_SETUP.md).

---

## API Overview

The preferred prefix is `/api/v1/`. Core auth, household, bill, and dashboard routes also remain mounted under `/api/` for compatibility.

| Route | Module |
| :--- | :--- |
| `/api/v1/auth/` | Registration, login, profile, password recovery |
| `/api/v1/households/` | Households, memberships, invitations |
| `/api/v1/bills/` | Bills, extraction, splits, duplicates |
| `/api/v1/payments/` | Payments (`Idempotency-Key`), adjustments, voids, receipts |
| `/api/v1/documents/` | Uploaded bill documents & protected downloads |
| `/api/v1/recurring/` | Fixed & variable recurring schedules |
| `/api/v1/reminders/` | Reminders, snoozing, notification preferences & deliveries |
| `/api/v1/analytics/` | Summaries, spending trends, CSV reports |
| `/api/v1/ai/` | Conversational assistant & insights |
| `/api/v1/audit/` | Audit events & household activity trail |
| `/api/v1/dashboard/` | Aggregated Overview summary |

---

## Testing & CI

The [GitHub Actions workflow](.github/workflows/checks.yml) runs checks on both **SQLite** and **PostgreSQL**:

```powershell
python manage.py check
python manage.py makemigrations --check --dry-run
python -m pytest -q
```

To mirror CI with full migrations on a dedicated test database:

```powershell
python -m pytest -q --migrations
```

- Concurrency tests in [`apps/payments/tests/test_concurrent_ledger.py`](apps/payments/tests/test_concurrent_ledger.py) require **PostgreSQL** and are skipped automatically on SQLite.
- Standard payment behavior tests live in [`apps/payments/tests/test_payments.py`](apps/payments/tests/test_payments.py).

---

## Documentation

- **[Household Workflows](docs/household-workflows.md)** — Day-to-day usage, invitations, splits, reimbursements, accounting rules, and deployment checklist.
- **[WhatsApp Business API Setup](docs/WHATSAPP_BUSINESS_API_SETUP.md)** — Configuring Meta Cloud API for WhatsApp reminders.
- **[Full Reference Guide](GUIDE.md)** — Deep-dive walkthrough, demo accounts, and legacy reference details.
