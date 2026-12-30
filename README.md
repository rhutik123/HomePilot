![HomePilot — household finance](project-banner.svg)

**One bill, two people paying it.** HomePilot gives everyone in a household the same view of what’s due, who paid and how much remains.

[Run locally](#run-locally) · [Payment tests](apps/payments/tests/test_payments.py) · [Full guide](GUIDE.md)

## Follow an electricity bill

| Household activity | Outstanding balance |
| --- | ---: |
| Add a ₹2,400 bill and set a due date | ₹2,400 |
| Record a ₹900 payment | ₹1,500 |
| Another household member pays the remaining ₹1,500 | ₹0 |

What if both payments arrive together? On PostgreSQL, the [payment service](apps/payments/services/payment_service.py) locks the bill row while it records a payment and recalculates the balance. The next transaction reads the updated amount.

## Beyond the ledger

- **Capture a bill.** Upload a document and review the [extracted fields](apps/bills/services/extraction.py).
- **Plan next month.** Create a [recurring schedule](apps/recurring/services/schedule_service.py) and configure reminders with Celery and Redis.
- **Review spending.** Compare household expenses over time and trace changes through the audit history.

## Household tools

The [updated workflow guide](docs/household-workflows.md) covers invitations, bill splits, reimbursements, payday planning, calendar, document matching, reporting rules and deployment checks. New financial entries support INR. The project ships with local styles and icons.

## Run locally

Use Python 3.12 or later and Node.js 22.12+ with npm. In a fresh clone, run these commands from the repository root in PowerShell. The example configuration uses SQLite for a quick demo.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.lock
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm ci --prefix frontend
npm run build --prefix frontend
python manage.py migrate
# Optional, only in an empty demonstration database
# python manage.py seed_demo_data
python manage.py runserver
```

Open [HomePilot](http://127.0.0.1:8000/) and register. If you seeded a demo database, sign in with a [demo account](GUIDE.md#demo-accounts). Use sample data only. Switch to PostgreSQL to test row locking.

**React development** · Run `npm run dev --prefix frontend` in a second terminal to rebuild on changes. Refresh the Django page to see edits. Django serves the React bundle on the usual page URLs and falls back to the original templates when the bundle is missing. For deployments, run the frontend build before `python manage.py collectstatic`.

**Tests** · Run `python -m pytest -q` in the activated environment. The [guide](GUIDE.md) covers database settings, background workers, API endpoints and deployment.
