# Household workflows

## Upgrading a local checkout

Back up the database and uploaded media before applying migrations. Use Python 3.14 with the pinned versions in requirements.lock to match the reviewed build. Keep the local .env private. For a fresh clone copy .env.example to .env first.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py runserver
```

The app ships with compiled CSS and icons. To rebuild after changing utility classes, run `npm ci` followed by `npm run build`. Serve collected static files in deployment. On the Desktop installation, migrations have already been applied.

## Getting started

1. Sign up and open Settings. Create a household or accept a pending invitation. To invite a registered user, open Household and enter their username or email. They can accept in Settings for seven days. Invitations are in-app. An owner can revoke a pending invitation, transfer ownership or rename the home.
2. Select a household above the page. Use Search for bills, references, receipts, members, schedules and navigation. The All households summary is read-only. Each write form carries the selected household so a stale tab can be detected.
3. Open Add bill. Upload one or more files or enter the details manually. Review original currency and amount before saving. Duplicate hints match provider and due date or reference. To reuse a bill, open its details and link the draft. Link an upcoming schedule within 15 days to advance that cycle.
4. Open a bill and record a payment already made. The confirmation shows the household, provider, payer, method and date. HomePilot does not transfer money. If a receipt fails, attach it from payment history or Documents. Owners can adjust or void an entry.
5. Select equal or custom shares under a bill. The first selected members in account ID order receive any spare paise. Record reimbursements separately. Positive amounts in the split are still owed, negative positions are credits. Reimbursements do not change what is owed to the provider. Recorded reimbursements lock the split.
6. Set payday and time zone in Settings. Calendar and budgets shows confirmed balances due before payday separately from scheduled estimates. Budgets recur each month by category and count bills by due date. Enter zero to remove a limit. The calendar includes fixed and variable estimates. A variable cycle waits for manual confirmation or a linked invoice.
7. Snooze an eligible unsent reminder from the bill. Notifications cannot be moved beyond the due date. See Settings for worker check-ins, channel successes and local service configuration.

## Accounting conventions

New bills, schedules and payments use INR only. No exchange rates are assumed. Review any legacy foreign-currency entries before migrating another database. The active Desktop database contained none at upgrade. Overdue is determined by local date and remaining balance. A partially paid bill can also be overdue. Do not add the partial and overdue counts together.

Reports group bills by due date. Payment totals are net of subsequent adjustments and restate the original payment date. The payments CSV contains gross and adjustment columns in addition to net. The next seven days and recurring cards are current snapshots. The trend is a fixed six-calendar-month comparison. For an audit trail, use the bill history and household audit page.

## APIs and compatibility

The preferred prefix is /api/v1/. The auth, households, bills and dashboard endpoints also keep the earlier /api/ prefix. Payments, documents, recurring, reminders, ai, analytics and audit already use /api/v1/. Dashboard summary accepts a household query parameter and uses the active session home by default. Supply the household filter explicitly on other list APIs when the client is displaying only one household.

The add_member endpoint now creates a pending invitation. The recipient accepts in Settings. Client applications posting to payments should reuse a UUID in the Idempotency-Key header for identical retries. Posting the same key with different payment fields is rejected. A saved payment can return receipt_saved false. Retry only the receipt. Use adjustment and void actions to correct payment history. The variable schedule trigger requires confirm_estimate=yes.

## Deployment checks

The example setup uses SQLite, local rule-based extraction and chat, inline jobs and console email. Password recovery links are printed by the development server. Configure mail delivery before relying on email. OCR requires Tesseract. Live Gemini and WhatsApp require separate provider configuration.

For a deployment, use PostgreSQL, Redis, a worker and one beat scheduler. Set CELERY_TASK_ALWAYS_EAGER=False. Run the worker and scheduler in separate processes from the repository root in the deployed environment.

```
celery -A config worker --loglevel=info
celery -A config beat --loglevel=info
```

Check Settings for a new heartbeat every five minutes. Use sample data to verify the external channels, OCR, attachment storage and provider responses. Test worker recovery and restore a database and matching media backup into an isolated environment before accepting real records. The web server alone does not run periodic jobs.

Run `python -m pytest -q --migrations` on a dedicated test database. The concurrency tests require PostgreSQL and are skipped on SQLite. The CI workflow runs both database engines. Use `python manage.py makemigrations --check --dry-run` to detect drift.
