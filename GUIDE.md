> For the current ledger, UI and API behavior, see [Household workflows](docs/household-workflows.md). It supersedes older examples below.

<div align="center">

# 🏠 HomePilot

### Your household bills, organised. Your payments, under control.

A household finance and bill-management platform built with Django.

Manage household bills, track payments, automate recurring expenses, receive reminders, analyse spending patterns, and interact with an AI-powered household assistant — all from one shared workspace.

**Household Finance · Document Intelligence · Payment Tracking · Automation · AI Insights**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-5.1%20to%206.x-092E20?logo=django&logoColor=white)
![DRF](https://img.shields.io/badge/Django%20REST%20Framework-API-A30000?logo=django)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supported-4169E1?logo=postgresql&logoColor=white)
![Celery](https://img.shields.io/badge/Celery-Background%20Tasks-37814A?logo=celery&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-Task%20Broker-DC382D?logo=redis&logoColor=white)

</div>

---

## 📌 Overview

Managing household finances involves more than paying individual bills. Families and shared households need to coordinate payment responsibilities, track due dates, manage recurring expenses, store receipts, and understand where their money is going.

**HomePilot brings these activities together in one centralized platform.**

Household members can upload bills, manually enter expenses, review automatically extracted information, assign payment responsibilities, record full or partial payments, and monitor outstanding balances.

The platform also supports recurring bill generation, automated reminders, multi-channel notifications, financial analytics, and an AI-powered conversational assistant.

HomePilot is built as a **Django modular monolith**, with separate applications responsible for different business domains. It provides both a browser-based dashboard and a REST API.

### The HomePilot Workflow

```mermaid
flowchart TD
    A[Create Account] --> B[Create or Join Household]
    B --> C[Add Household Bill]

    C --> D{Input Method}
    D -->|Upload Document| E[Document Processing]
    D -->|Manual Entry| F[Review Bill Details]

    E --> G[OCR and Data Extraction]
    G --> F

    F --> H[Save Bill and Assign Responsibility]

    H --> I[Payment Tracking]
    H --> J[Schedule Reminders]
    H --> K[Recurring Bill Management]
    H --> L[Financial Analytics]

    I --> M[Update Outstanding Balance]
    J --> N[Email / In-App / WhatsApp]
    K --> O[Generate Future Bills]
    L --> P[Reports and Spending Insights]

    M --> Q[Household Dashboard]
    N --> Q
    O --> Q
    P --> Q
```

---

## ✨ Core Features

### 1. Shared Household Workspace

HomePilot supports multiple users within a shared household.

Members can collaborate on household financial records while maintaining household-level data isolation.

Features include:

- Create a household.
- Add registered users as household members.
- Assign household ownership.
- Support Owner and Member roles.
- Associate bills with a household.
- Assign bills to individual members.
- View shared household financial information.
- Enforce household-scoped access to financial records.

This makes HomePilot suitable for families and shared living arrangements where multiple people contribute to household expenses.

### 2. Bill Management

Manage household expenses through a centralized bill-management system.

Bills can be created manually or through the document-processing workflow.

Each bill can contain information such as:

- Provider name.
- Bill category.
- Amount.
- Currency.
- Issue date.
- Due date.
- Billing period.
- Reference number.
- Assigned household member.
- Payment status.
- Outstanding balance.
- Associated documents.

Supported bill statuses:

| Status | Description |
|---|---|
| `PENDING` | Bill has not been fully paid. |
| `PARTIALLY_PAID` | A portion of the bill has been paid. |
| `PAID` | The bill has been fully settled. |
| `OVERDUE` | The bill has passed its due date without being fully settled. |

The dashboard helps users identify upcoming payments, overdue bills, completed payments, and outstanding obligations.

### 3. Bill Document Intelligence

One of HomePilot's major features is its document-processing pipeline.

Instead of manually entering every field from a bill, users can upload a document and extract structured information.

**Supported formats:**

- PDF
- JPG
- JPEG
- PNG
- WEBP

Maximum upload size: **10 MB**.

#### Document Processing Pipeline

```mermaid
flowchart TD
    A[Upload Bill Document] --> B[Validate File]
    B --> C[Calculate SHA-256 Hash]
    C --> D[Check for Duplicate]
    D --> E[Create Processing Job]
    E --> F[Extract Document Text]

    F --> G{Document Type}
    G -->|Digital PDF| H[PDF Text Extraction]
    G -->|Scanned PDF or Image| I[Tesseract OCR]

    H --> J[Structured Data Extraction]
    I --> J

    J --> K[Mock or Gemini Provider]
    K --> L[Extracted Bill Information]
    L --> M[Review Extracted Fields]
    M --> N[Confirm Bill]
```

#### Extraction Capabilities

The processing pipeline can:

- Extract embedded text from digital PDFs.
- Perform OCR on images and scanned documents when Tesseract is available.
- Send extracted text to a configured structured-data extraction provider.
- Extract structured bill information.
- Store extraction results and confidence information.
- Detect potential duplicate documents using file hashes.
- Flag possible duplicate bills using provider, amount, and due date comparisons.
- Allow users to review extracted information before confirming a bill.

#### AI Extraction Providers

| Provider | Description |
|---|---|
| Mock | Deterministic local/demo extraction without an external AI API key. |
| Gemini | Uses Google's Gemini integration when configured. |

Extraction is not guaranteed to be correct. Low-quality scans, unusual layouts, and unclear text can produce inaccurate results.

Users should review extracted information before confirming financial records.

### 4. Payment Ledger

HomePilot implements a payment ledger that supports multiple payments against a single bill.

Features include:

- Full payments.
- Partial payments.
- Multiple payment records per bill.
- Payment dates.
- Payment methods.
- Transaction references.
- Payment notes.
- Receipt attachments.
- Payment adjustments.
- Payment reversals and voids.
- Bill payment history.

Supported payment methods include:

- UPI.
- Bank transfer.
- Credit card.
- Debit card.
- Net banking.
- Cash.
- Other.

#### Balance Calculation

The outstanding balance is derived from payment records.

```text
Outstanding Balance = Bill Amount - Total Paid
```

For example:

| Description | Amount |
|---|---:|
| Original Bill | ₹5,000 |
| First Payment | ₹2,000 |
| Second Payment | ₹1,000 |
| Total Paid | ₹3,000 |
| Outstanding Balance | ₹2,000 |

Payment operations use database transaction handling and row-level locking to protect balance updates from concurrent requests.

### 5. Recurring Bill Management

Many household expenses repeat at predictable intervals.

HomePilot supports recurring schedules that automatically generate future bill occurrences.

Supported frequencies:

- Monthly.
- Quarterly.
- Yearly.

A recurring schedule stores information such as:

- Expected amount.
- Provider.
- Category.
- Assigned member.
- Frequency.
- Next due date.
- Active or paused status.

Additional functionality:

- Create recurring schedules.
- Pause schedules.
- Resume schedules.
- Generate future occurrences.
- Catch up on missed periods.
- View generated occurrences.
- Prevent duplicate occurrences through schedule/period uniqueness constraints.

The recurring service supports a configurable look-ahead window, which defaults to 15 days.

### 6. Automated Payment Reminders

HomePilot can schedule reminders around important bill milestones.

| Milestone | Reminder |
|---|---|
| 7 days before | Upcoming payment reminder |
| 3 days before | Nearing due-date reminder |
| 1 day before | Last-day reminder |
| Due date | Payment due today |
| After due date | Overdue alert |

Users can configure notification preferences for supported channels and reminder milestones.

#### Notification Channels

**In-App Notifications**

- Household notification inbox.
- Payment reminders.
- Overdue alerts.
- Notification history.

**Email Notifications**

Uses Django's configured email backend.

The default development configuration prints email messages to the terminal rather than sending real emails.

**WhatsApp Notifications**

Supports integration with the Meta WhatsApp Cloud API.

The application also supports simulated delivery for development and testing.

Notification delivery attempts and outcomes are recorded so failures are not silently treated as successful deliveries.

### 7. AI Household Assistant

HomePilot includes a conversational assistant that can answer questions about household financial activity.

The assistant maintains conversation history and can use a controlled collection of **11 household-scoped tools**.

It can retrieve information about:

- Upcoming bills.
- Overdue bills.
- Unpaid bills.
- Monthly spending.
- Household spending.
- Category-wise expenses.
- Provider-wise expenses.
- Spending comparisons.
- Payment summaries.
- Recurring bills.
- Individual bill details and payment history.

#### Controlled Tool Architecture

The assistant does not receive unrestricted SQL or direct database access.

Instead, it uses predefined application tools.

```mermaid
flowchart TD
    A[User Question] --> B[Conversational Assistant]
    B --> C[Select Appropriate Tool]
    C --> D[Validate Household Access]
    D --> E[Django ORM Query]
    E --> F[Structured Result]
    F --> G[Assistant Response]
    G --> H[Display to User]
```

Important design decisions:

- Tools operate within the current household context.
- Tool handlers validate household membership.
- Financial calculations are performed by application logic.
- Monetary calculations use Decimal arithmetic.
- The language model interprets and explains retrieved results.

#### Assistant Providers

| Provider | Description |
|---|---|
| Mock | Local assistant behaviour without a live AI provider. |
| Gemini | Live conversational assistant using Google's Gemini integration. |

### 8. Spending Insights and Anomaly Detection

HomePilot analyses historical household bill information to identify potentially unusual spending patterns.

The insights service can identify:

- Unusual spending changes.
- Category-level spending increases.
- Historical spending patterns.
- Upcoming financial obligations.
- Potential anomalies in household expenses.

Insights can be generated on demand or through scheduled background tasks.

Users can dismiss generated insights from the dashboard.

These insights are intended as decision-support information, not financial advice or guaranteed predictions.

### 9. Analytics and Financial Reports

The analytics module provides a consolidated view of household financial activity.

Available analytics include:

- Household financial overview.
- Payment completion summaries.
- Category-wise spending.
- Provider-wise spending.
- Month-over-month spending trends.
- Recurring expense summaries.
- Payment summaries.

#### Export Options

**CSV Export**

Export financial information for further analysis in spreadsheet applications.

**PDF Export**

Generate downloadable financial statements using ReportLab.

### 10. Audit History

HomePilot includes a dedicated audit application for recording important application events.

Audited activity can include:

- Document processing.
- Payment operations.
- Notification delivery.
- AI tool execution.
- Other important domain events.

Audit metadata is sanitized to reduce the risk of retaining credential-like information.

### 11. Authentication and Access Control

HomePilot uses Django authentication and a custom user model.

Features include:

- User registration.
- Login and logout.
- Current-user API.
- Household membership management.
- Owner and Member roles.
- Household-scoped data access.
- Protected document downloads.
- Authentication throttling.
- Password validation.

The REST API uses authenticated access by default.

---

## 🏗️ Architecture

HomePilot follows a **Django Modular Monolith Architecture**.

Rather than deploying every business domain as a separate microservice, the application organizes related functionality into independent Django apps that share a common application and database.

This provides clear separation of responsibilities without introducing unnecessary distributed-system complexity.

### High-Level Architecture

```mermaid
flowchart TB
    User[Household Member / API Client]

    subgraph Django[HomePilot Django Application]
        Web[Browser Dashboard]
        API[Django REST Framework]

        subgraph Apps[Domain Applications]
            Accounts[Accounts]
            Households[Households]
            Bills[Bills]
            Documents[Documents]
            Payments[Payments]
            Recurring[Recurring]
            Reminders[Reminders]
            AI[AI Assistant]
            Analytics[Analytics]
            Audit[Audit]
            Dashboard[Dashboard]
        end
    end

    DB[(SQLite / PostgreSQL)]
    Media[(Uploaded Files)]
    Redis[(Redis)]
    Worker[Celery Worker]
    Beat[Celery Beat]

    User --> Web
    User --> API

    Web --> Apps
    API --> Apps

    Apps --> DB
    Documents --> Media
    Payments --> Media

    Beat --> Redis
    Redis --> Worker
    Worker --> Documents
    Worker --> Recurring
    Worker --> Reminders
    Worker --> AI
```

### Django Application Responsibilities

| Application | Responsibility |
|---|---|
| `accounts` | Custom user model, registration, authentication, and demo-data command. |
| `households` | Household creation, memberships, roles, and access control. |
| `bills` | Bill creation, management, status, and bill lifecycle operations. |
| `documents` | Document uploads, processing jobs, OCR, and extraction results. |
| `payments` | Payment records, receipts, adjustments, and reversals. |
| `recurring` | Recurring schedules and automatic bill generation. |
| `reminders` | Reminder scheduling, preferences, notifications, and delivery tracking. |
| `ai` | Conversational assistant, AI tools, and spending insights. |
| `analytics` | Financial analytics, CSV exports, and PDF reports. |
| `audit` | Audit events and metadata sanitization. |
| `dashboard` | Browser interface and dashboard functionality. |

### Background Processing

Celery handles asynchronous operations such as:

- Document processing.
- OCR and extraction.
- Reminder processing.
- Recurring bill generation.
- Spending insight generation.

Redis acts as the message broker and result backend when asynchronous execution is enabled.

Celery Beat schedules periodic tasks.

---

## 🗄️ Database Design

HomePilot uses Django ORM for database operations.

SQLite is configured for local development, while PostgreSQL is supported through the database configuration.

The application maintains separate domain models for household management, billing, documents, payments, recurring expenses, notifications, AI conversations, and audit records.

### Simplified Entity Relationships

```mermaid
erDiagram
    USER ||--o{ HOUSEHOLD_MEMBERSHIP : joins
    HOUSEHOLD ||--o{ HOUSEHOLD_MEMBERSHIP : contains

    HOUSEHOLD ||--o{ BILL : owns
    HOUSEHOLD ||--o{ DOCUMENT : stores
    HOUSEHOLD ||--o{ RECURRING_SCHEDULE : configures

    BILL ||--o{ PAYMENT : receives
    PAYMENT ||--o| PAYMENT_RECEIPT : has
    PAYMENT ||--o{ PAYMENT_ADJUSTMENT : has

    RECURRING_SCHEDULE ||--o{ RECURRING_OCCURRENCE : generates

    BILL ||--o{ BILL_REMINDER : schedules
    BILL_REMINDER ||--o{ NOTIFICATION_DELIVERY : records

    HOUSEHOLD ||--o{ AI_CONVERSATION : owns
    AI_CONVERSATION ||--o{ AI_MESSAGE : contains
    AI_MESSAGE ||--o{ AI_TOOL_EXECUTION : invokes

    HOUSEHOLD ||--o{ AUDIT_EVENT : records
```

The diagram is a simplified representation of the application's domain relationships.

---

## 🧰 Technology Stack

| Category | Technology | Purpose |
|---|---|---|
| Language | Python 3.12+ | Backend development |
| Web Framework | Django 5.1–6.x | Application framework |
| API Framework | Django REST Framework | REST API |
| Database | SQLite | Local development |
| Database | PostgreSQL | Supported alternative |
| Background Tasks | Celery | Asynchronous processing |
| Message Broker | Redis | Task queue and result backend |
| PDF Processing | pypdf | Digital PDF text extraction |
| OCR | Tesseract | Scanned document recognition |
| Python OCR Wrapper | pytesseract | Python integration with Tesseract |
| Image Processing | Pillow | Image handling |
| AI Integration | Google Gen AI SDK | Gemini integration |
| PDF Generation | ReportLab | Financial reports |
| Environment | python-dotenv | Environment configuration |
| Testing | pytest | Automated tests |
| Testing Integration | pytest-django | Django testing support |
| Production Server | Gunicorn | WSGI deployment |
| Frontend | Django Templates, HTML, CSS, JavaScript | Browser interface |
| UI Assets | Tailwind CSS, Lucide Icons | Styling and icons |

Full dependency specifications are available in [`requirements.txt`](requirements.txt).

---

## ⚙️ Getting Started

The default configuration is designed to make local development straightforward.

You can run HomePilot using:

- SQLite.
- Mock AI providers.
- Console email backend.
- Eager Celery execution.

This means you do not need to configure PostgreSQL, Redis, Gemini, or live notification providers just to explore the application.

### Prerequisites

- Python 3.12 or later.
- Git.
- pip.

Optional dependencies:

- Tesseract OCR for scanned documents and image-based bills.
- Redis for asynchronous task processing.
- PostgreSQL for PostgreSQL-based deployments.

### 1. Clone the Repository

```bash
git clone https://github.com/rhutik123/HomePilot.git
```

Navigate into the project:

```bash
cd HomePilot
```

### 2. Create a Virtual Environment

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**Windows Command Prompt**

```bat
python -m venv .venv
.venv\Scripts\activate
```

**Linux / macOS**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install Dependencies

Upgrade pip:

```bash
python -m pip install --upgrade pip
```

Install project dependencies:

```bash
pip install -r requirements.txt
```

### 4. Configure Environment Variables

Create a local `.env` file.

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

**Linux / macOS**

```bash
cp .env.example .env
```

The example configuration selects SQLite and enables eager Celery execution.

The project loads environment variables through `python-dotenv` in `manage.py`.

Keep `.env` private and never commit real API keys or passwords.

### 5. Apply Database Migrations

```bash
python manage.py migrate
```

This initializes the database tables.

### 6. Create an Administrator Account

Optional:

```bash
python manage.py createsuperuser
```

### 7. Start the Development Server

```bash
python manage.py runserver
```

Open the application:

**HomePilot Dashboard**

```text
http://127.0.0.1:8000/
```

**Django Administration**

```text
http://127.0.0.1:8000/admin/
```

The root page redirects authenticated users to the dashboard and unauthenticated users to the login page.

---

## 🧪 Demo Data

HomePilot includes a management command that populates a local database with sample records across its major application domains.

Run:

```bash
python manage.py seed_demo_data
```

The command creates a sample household with users, bills, payments, recurring records, notifications, and insights.

### Demo Accounts

| User | Role | Username | Password |
|---|---|---|---|
| Alice Sharma | Owner / Admin | `alice` | `Password123!` |
| Bob Sharma | Member | `bob` | `Password123!` |
| Carol Sharma | Member | `carol` | `Password123!` |

**Important:** These are predictable development credentials. Never use them in a public deployment or run the demo seeder against a production database.

---

## 🔧 Environment Configuration

HomePilot supports environment-based configuration.

The most important variables are listed below.

| Variable | Purpose |
|---|---|
| `DJANGO_SETTINGS_MODULE` | Selects the Django settings module. |
| `DJANGO_SECRET_KEY` | Django secret key. |
| `DJANGO_DEBUG` | Development debug flag. |
| `DJANGO_ALLOWED_HOSTS` | Allowed hostnames in production. |
| `DB_ENGINE` | Database backend. |
| `DB_NAME` | Database name or SQLite filename. |
| `DB_USER` | PostgreSQL username. |
| `DB_PASSWORD` | PostgreSQL password. |
| `DB_HOST` | Database host. |
| `DB_PORT` | Database port. |
| `CELERY_TASK_ALWAYS_EAGER` | Controls synchronous or asynchronous task execution. |
| `CELERY_BROKER_URL` | Celery broker URL. |
| `CELERY_RESULT_BACKEND` | Celery result backend. |
| `BILL_EXTRACTION_BACKEND` | Bill extraction provider: `mock` or `gemini`. |
| `AI_ASSISTANT_BACKEND` | Assistant provider: `mock` or `gemini`. |
| `GEMINI_API_KEY` | Google Gemini API key. |
| `TESSERACT_CMD` | Optional custom Tesseract executable path. |
| `EMAIL_BACKEND` | Django email backend. |
| `DEFAULT_FROM_EMAIL` | Default sender address. |
| `WHATSAPP_API_TOKEN` | Meta WhatsApp API token. |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp sender phone number ID. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | WhatsApp Business Account ID. |
| `WHATSAPP_SIMULATION_ENABLED` | Enables simulated WhatsApp delivery. |

The complete example configuration is available in `.env.example`.

### PostgreSQL Configuration

To use PostgreSQL instead of SQLite, update the database settings in `.env`:

```env
DB_ENGINE=django.db.backends.postgresql
DB_NAME=homepilot_db
DB_USER=postgres
DB_PASSWORD=your_secure_password
DB_HOST=localhost
DB_PORT=5432
```

Create the database in PostgreSQL and apply migrations:

```bash
python manage.py migrate
```

The PostgreSQL driver is included in `requirements.txt`.

### Enable Gemini

By default, HomePilot uses mock providers.

To enable live Gemini integrations:

```env
BILL_EXTRACTION_BACKEND=gemini
AI_ASSISTANT_BACKEND=gemini
GEMINI_API_KEY=your_google_ai_api_key
```

Restart the Django server and any Celery workers after changing environment variables.

### Configure Tesseract OCR

`pytesseract` is a Python wrapper. The actual Tesseract OCR executable must also be installed on the operating system.

After installing Tesseract, make sure it is available through your system PATH.

If it is installed in a custom location, configure:

```env
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
```

Digital PDF extraction can use embedded text through `pypdf`. Scanned documents and images require Tesseract.

---

## ⚡ Celery and Redis

HomePilot uses Celery for background task processing.

For initial local development, the supplied configuration uses:

```env
CELERY_TASK_ALWAYS_EAGER=True
```

This executes tasks synchronously inside the Django process.

You do not need Redis for the basic local setup.

### Enable Asynchronous Processing

To run tasks asynchronously:

1. Install and start Redis.
2. Set `CELERY_TASK_ALWAYS_EAGER=False`.
3. Start a Celery worker.
4. Start Celery Beat for periodic scheduling.

**Celery Worker — Windows**

```powershell
celery -A config worker --pool=solo --loglevel=info
```

**Celery Worker — Linux / macOS**

```bash
celery -A config worker --loglevel=info
```

**Celery Beat**

```bash
celery -A config beat --loglevel=info
```

Run the worker and Beat in separate terminals.

### Scheduled Tasks

The application defines periodic tasks in `config/settings/base.py`.

| Task | Frequency | Purpose |
|---|---|---|
| `generate_recurring_bills_task` | Daily | Generate due recurring bill occurrences. |
| `process_daily_reminders` | Daily | Process scheduled bill reminders. |
| `check_and_update_overdue_bills` | Daily | Update overdue bills and create alerts. |
| `generate_spending_insights_task` | Weekly | Generate household spending insights. |

The current configuration uses interval-based schedules rather than fixed wall-clock execution times.

---

## 🔌 REST API

HomePilot provides a REST API through Django REST Framework.

API endpoints require authentication by default.

The configured authentication methods include:

- Session Authentication.
- HTTP Basic Authentication.

The API also includes request throttling and page-number pagination.

### API Overview

| Domain | Base Path | Functionality |
|---|---|---|
| Authentication | `/api/auth/` | Registration, login, logout, current user. |
| Households | `/api/households/` | Household and membership management. |
| Bills | `/api/bills/` | Bill creation and management. |
| Documents | `/api/v1/documents/` | Upload, processing, extraction, and downloads. |
| Payments | `/api/v1/payments/` | Payments, receipts, adjustments, and reversals. |
| Recurring | `/api/v1/recurring/` | Recurring schedules and occurrences. |
| Reminders | `/api/v1/reminders/` | Reminders, preferences, and notifications. |
| AI | `/api/v1/ai/` | Conversations, messages, and spending insights. |
| Analytics | `/api/v1/analytics/` | Financial analytics and reports. |
| Audit | `/api/v1/audit/` | Household audit events. |
| Dashboard | `/api/dashboard/` | Dashboard summary information. |

### Example API Endpoints

```text
POST   /api/auth/register/
POST   /api/auth/login/
GET    /api/auth/me/

GET    /api/households/

GET    /api/bills/
GET    /api/bills/upcoming/
GET    /api/bills/overdue/

POST   /api/bills/documents/upload/

POST   /api/v1/documents/upload/
POST   /api/v1/documents/{id}/process/

POST   /api/v1/payments/
POST   /api/v1/payments/{id}/upload_receipt/

POST   /api/v1/recurring/{id}/pause/
POST   /api/v1/recurring/{id}/resume/

POST   /api/v1/ai/conversations/{id}/send_message/

GET    /api/v1/analytics/overview/
GET    /api/v1/analytics/reports/csv/
GET    /api/v1/analytics/reports/pdf/

GET    /api/v1/audit/
```

The exact request payloads, serializers, filters, and action-specific response formats are defined in the individual Django applications.

---

## 🖥️ Browser Dashboard

HomePilot also provides a browser-based interface using Django templates.

Main pages include:

| Page | URL |
|---|---|
| Login | `/login/` |
| Registration | `/register/` |
| Dashboard | `/dashboard/` |
| Bills | `/bills/` |
| Bill Upload | `/bills/upload/` |
| Recurring Schedules | `/recurring/` |
| Notifications | `/notifications/` |
| Notification Preferences | `/notifications/preferences/` |
| Spending Insights | `/insights/` |
| AI Assistant | `/assistant/` |
| Reports | `/reports/` |
| Audit Log | `/audit/` |
| Household Settings | `/household/` |

The shared interface includes a dark/light theme switch.

The browser UI uses CDN-hosted frontend assets, so an internet connection is required for externally hosted fonts, Tailwind CSS, and Lucide icons to load.

---

## 🧪 Running Tests

HomePilot uses:

- pytest.
- pytest-django.

Run the complete test suite:

```bash
pytest -q
```

Run individual application test suites:

```bash
pytest apps/accounts/tests/
pytest apps/households/tests/
pytest apps/bills/tests/
pytest apps/documents/tests/
pytest apps/payments/tests/
pytest apps/recurring/tests/
pytest apps/reminders/tests/
pytest apps/ai/tests/
pytest apps/analytics/tests/
pytest apps/audit/tests/
pytest apps/dashboard/tests/
```

The tests cover important application workflows, including authentication, household access boundaries, document validation, payment calculations, reminders, AI behaviour, analytics, and audit handling.

---

## 🔐 Security and Production Considerations

HomePilot includes several security and data-integrity measures:

- Authenticated API access by default.
- Household-scoped data access.
- User and membership validation.
- Protected document downloads.
- File validation and size restrictions.
- Duplicate document detection.
- Authentication throttling.
- Django CSRF protection.
- Payment transaction handling.
- Row-level locking in payment operations.
- Sanitized audit metadata.
- Production-specific Django settings.

### Production Settings

The project includes separate settings modules:

```text
config.settings.development
config.settings.production
```

The production settings module:

- Disables Django debug mode.
- Requires an explicitly configured secret key.
- Requires an allowed-host list.
- Validates PostgreSQL credentials when PostgreSQL is selected.
- Enables HTTPS-oriented cookie and security-header settings.
- Disables eager Celery execution.

Before deployment, configure:

- A unique and strong `DJANGO_SECRET_KEY`.
- Restrictive `DJANGO_ALLOWED_HOSTS`.
- PostgreSQL or another deliberately configured production database.
- Persistent, access-controlled media storage.
- Database and uploaded-file backups.
- Redis and Celery workers where asynchronous processing is required.
- Celery Beat for periodic tasks.
- A real email provider.
- WhatsApp credentials if live WhatsApp notifications are required.
- Error monitoring and operational logging.

The repository also includes a WhatsApp integration guide:

[`docs/WHATSAPP_BUSINESS_API_SETUP.md`](docs/WHATSAPP_BUSINESS_API_SETUP.md)

**Important:** Security controls in the application do not replace a deployment-specific security review. Uploaded financial documents and receipts should be stored and backed up securely.

---

## 📁 Project Structure

```text
HomePilot/
│
├── apps/
│   │
│   ├── accounts/
│   │   ├── management/
│   │   │   └── commands/
│   │   │       └── seed_demo_data.py
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── households/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── bills/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── documents/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── services/
│   │   ├── tasks.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── payments/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── services/
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── recurring/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── services/
│   │   ├── tasks.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── reminders/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── services/
│   │   ├── tasks.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── ai/
│   │   ├── migrations/
│   │   ├── services/
│   │   ├── tasks.py
│   │   ├── models.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── analytics/
│   │   ├── services/
│   │   ├── views.py
│   │   └── urls.py
│   │
│   ├── audit/
│   │   ├── migrations/
│   │   ├── models.py
│   │   ├── services.py
│   │   ├── views.py
│   │   └── urls.py
│   │
│   └── dashboard/
│       ├── views.py
│       ├── web_urls.py
│       └── urls.py
│
├── config/
│   ├── settings/
│   │   ├── base.py
│   │   ├── development.py
│   │   └── production.py
│   ├── celery.py
│   ├── urls.py
│   ├── asgi.py
│   └── wsgi.py
│
├── docs/
│   └── WHATSAPP_BUSINESS_API_SETUP.md
│
├── templates/
│
├── .env.example
├── .gitignore
├── manage.py
├── pytest.ini
├── requirements.txt
└── README.md
```

---

## 🚧 Future Improvements

Potential directions for extending HomePilot include:

- More granular household permission levels.
- Invitation links and improved household onboarding.
- Additional document extraction providers.
- More advanced bill-field correction workflows.
- More configurable reminder schedules.
- Expanded financial analytics.
- Additional notification integrations.
- API schema generation and interactive API documentation.
- Deployment automation and monitoring.
- More advanced household budgeting capabilities.

These are potential future enhancements, not claims about currently implemented functionality.

---

## 👨‍💻 Author

**Rhutik Bhoir**

GitHub: [@rhutik123](https://github.com/rhutik123)

---

<div align="center">

### HomePilot

**Your household bills, organised. Your payments, under control.**

Built with Python, Django, and a focus on reliable household finance workflows.

</div>
