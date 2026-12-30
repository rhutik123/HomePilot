import calendar
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.audit.services import AuditService
from apps.households.models import Budget
from apps.payments.services.payment_service import PaymentService
from apps.recurring.models import RecurringSchedule
from apps.recurring.services.schedule_service import (
    calculate_next_due_date,
    get_period_identifier,
)

from .ledger import money
from .models import Bill, BillCategory, BillDocument, BillShare, Reimbursement


def participants(bill):
    return User.objects.filter(household_memberships__household=bill.household).order_by("pk")


def balances(bill):
    rows = {}
    for share in bill.shares.select_related("user"):
        rows[share.user] = share.amount
    if not rows:
        return []
    result = dict(rows)
    for p in bill.payments.select_related("paid_by").prefetch_related("adjustments"):
        result[p.paid_by] = result.get(p.paid_by, 0) - p.net_amount
    for transfer in bill.reimbursements.select_related("sender", "recipient"):
        result[transfer.sender] = result.get(transfer.sender, 0) - transfer.amount
        result[transfer.recipient] = result.get(transfer.recipient, 0) + transfer.amount
    return [(u, rows.get(u, 0), abs(value), value < 0) for u, value in result.items()]


def save_split(bill, data):
    if bill.reimbursements.exists():
        raise ValidationError("Existing reimbursements lock the split.")
    bill.shares.all().delete()
    if data["action"] == "clear":
        return
    people = list(participants(bill).filter(pk__in=data.getlist("people")))
    if not people:
        raise ValidationError("Select at least one member.")
    cents, extra = divmod(int(bill.amount * 100), len(people))
    amounts = [Decimal(cents + (i < extra)) / 100 for i in range(len(people))]
    if data.get("mode") == "custom":
        amounts = [money(data.get(f"share_{person.pk}") or 0) for person in people]
    if min(amounts) < 0 or sum(amounts) != bill.amount:
        raise ValidationError("Shares must be non-negative and add up to the bill total.")
    BillShare.objects.bulk_create([BillShare(bill=bill, user=u, amount=v) for u, v in zip(people, amounts)])


@transaction.atomic
def update_bill_tools(request, bill_id):
    data, user = request.POST, request.user
    bill = get_object_or_404(Bill.objects.select_for_update(), household=request.home, pk=bill_id)
    action = data.get("action")
    if action == "receipt":
        payment = get_object_or_404(bill.payments, pk=data["payment"])
        if hasattr(payment, "receipt") or not request.FILES.get("file"):
            raise ValidationError("Select a payment with no receipt and choose a file.")
        PaymentService.attach_receipt(payment, user, request.FILES["file"])
    elif action == "snooze":
        reminder = get_object_or_404(
            bill.reminders, pk=data["id"], sent_to=user, is_sent=False, status="PENDING"
        )
        until = date.fromisoformat(data["until"])
        if until <= max(reminder.remind_at, timezone.localdate()) or until > bill.due_date:
            raise ValidationError("Choose a later reminder date on or before the due date.")
        reminder.remind_at = until
        reminder.save(update_fields=["remind_at"])
    elif action in ("split", "clear"):
        save_split(bill, data)
    elif action == "reimburse":
        sender = get_object_or_404(participants(bill), pk=data["sender"])
        receiver = get_object_or_404(participants(bill), pk=data["recipient"])
        if sender != user and not request.home.is_owner(user):
            raise ValidationError("Only the sender or an owner can record this.")
        amount = money(data["amount"])
        net = {person: -value if credit else value for person, share, value, credit in balances(bill)}
        if amount <= 0 or amount > min(net.get(sender, 0), -net.get(receiver, 0)):
            raise ValidationError("Check what the sender owes and the recipient is owed.")
        Reimbursement.objects.create(
            bill=bill, sender=sender, recipient=receiver, amount=amount, recorded_by=user
        )
    elif action == "link":
        doc = get_object_or_404(
            BillDocument.objects.select_for_update(), pk=data["doc"], household=request.home, bill=None
        )
        doc.bill = bill
        doc.save(update_fields=["bill"])
    elif action == "match":
        schedule = get_object_or_404(
            RecurringSchedule.objects.select_for_update(), pk=data["schedule"], household=request.home
        )
        if hasattr(bill, "recurring_occurrence") or schedule.next_due_date != date.fromisoformat(data["due"]):
            raise ValidationError("Already matched or schedule changed.")
        period = get_period_identifier(schedule.next_due_date, schedule.frequency)
        if schedule.occurrences.filter(period_identifier=period).exists():
            raise ValidationError("This period already has a bill.")
        schedule.occurrences.create(bill=bill, period_identifier=period)
        schedule.next_due_date = calculate_next_due_date(
            schedule.next_due_date, schedule.frequency, schedule.interval_count, schedule.day_of_month
        )
        schedule.save(update_fields=["next_due_date"])
    else:
        raise ValidationError("Unknown action.")
    AuditService.log(
        action=AuditEvent.Action.BILL_UPDATED,
        actor=user,
        household=request.home,
        entity=bill,
        description=f"{bill.provider_name} · {action}",
        metadata={"bill_id": bill.pk, "operation": action},
    )


@login_required(login_url="/login/")
@require_POST
def bill_tools(request, bill_id):
    try:
        update_bill_tools(request, bill_id)
        messages.success(request, "Saved.")
    except (InvalidOperation, ValueError, ValidationError, KeyError, OSError) as exc:
        messages.error(
            request,
            " ".join(exc.messages)
            if isinstance(exc, ValidationError)
            else "Check the form or retry the attachment.",
        )
    return redirect("dashboard_web:bill-detail", bill_id=bill_id)


def extras(bill, user):
    payments = bill.payments.values_list("id", flat=True)
    events = AuditEvent.objects.filter(household=bill.household).filter(
        Q(entity_type__iexact="bill", entity_id=str(bill.id))
        | Q(entity_type__iexact="payment", entity_id__in=[str(p) for p in payments])
        | Q(metadata__bill_id=bill.id)
    )
    return dict(
        people=participants(bill),
        shares=balances(bill),
        events=events.order_by("-created_at")[:40],
        reminders=bill.reminders.filter(
            sent_to=user, is_sent=False, status="PENDING", remind_at__lt=bill.due_date
        ),
        schedules=RecurringSchedule.objects.filter(
            household=bill.household,
            is_active=True,
            next_due_date__range=(bill.due_date - timedelta(days=15), bill.due_date + timedelta(days=15)),
        ),
        drafts=BillDocument.objects.filter(household=bill.household, bill=None),
    )


def next_month(day):
    return (day.replace(day=28) + timedelta(days=4)).replace(day=1)


def next_payday(today, payday):
    start = (
        today
        if today.day < payday and today.day < calendar.monthrange(today.year, today.month)[1]
        else next_month(today)
    )
    return start.replace(day=min(payday, calendar.monthrange(start.year, start.month)[1]))


@login_required(login_url="/login/")
def plan(request):
    home = request.home
    if not home:
        return redirect("/settings/")
    today = timezone.localdate()
    if request.method == "POST":
        try:
            category = request.POST["category"]
            limit = money(request.POST["limit"])
            if category not in BillCategory.values or limit < 0 or not home.is_owner(request.user):
                raise ValueError
            if limit:
                Budget.objects.update_or_create(household=home, category=category, defaults={"limit": limit})
            else:
                Budget.objects.filter(household=home, category=category).delete()
        except (ValidationError, ValueError, InvalidOperation, KeyError):
            messages.error(request, "Owners can set a non-negative monthly limit.")
        return redirect("/plan/")
    try:
        first = date.fromisoformat(request.GET.get("month", today.strftime("%Y-%m")) + "-01")
        if not 1900 <= first.year <= 9900:
            raise ValueError
    except ValueError:
        first = today.replace(day=1)
    end = next_month(first)
    prev = (first - timedelta(days=1)).replace(day=1)
    payday_date = next_payday(today, getattr(request.prefs, "payday", 1))
    bills = Bill.objects.filter(household=home, currency="INR")
    period = list(bills.filter(due_date__gte=first, due_date__lt=end).order_by("due_date"))
    due = bills.filter(outstanding_balance__gt=0, due_date__lt=payday_date).exclude(status="PAID")
    days = {d: [] for d in range(32)}
    for bill in period:
        days[bill.due_date.day].append(bill)
    forecast = []
    for schedule in RecurringSchedule.objects.filter(household=home, is_active=True):
        d = schedule.next_due_date
        while d < max(end, payday_date) and (not schedule.end_date or d <= schedule.end_date):
            if first <= d < end:
                days[d.day].append(schedule)
            if d < payday_date:
                forecast.append((d, schedule))
            following = calculate_next_due_date(
                d, schedule.frequency, max(1, schedule.interval_count), schedule.day_of_month
            )
            if following <= d:
                break
            d = following
    budgets = []
    prior = dict(
        bills.filter(due_date__gte=prev, due_date__lt=first)
        .values("category")
        .annotate(value=Sum("amount"))
        .values_list("category", "value")
    )
    limits = dict(Budget.objects.filter(household=home).values_list("category", "limit"))
    for key, label in BillCategory.choices:
        rows = [b for b in period if b.category == key]
        total = sum(b.amount for b in rows)
        limit = limits.get(key)
        if rows or limit or key in prior:
            budgets.append((label, rows, total, limit, limit and total > limit, total - prior.get(key, 0)))
    return render(
        request,
        "workspace/plan.html",
        dict(
            household=home,
            owner=home.is_owner(request.user),
            first=first,
            prev=prev,
            end=end,
            payday=payday_date,
            confirmed=due.aggregate(v=Sum("outstanding_balance"))["v"] or 0,
            due=due,
            estimates=sorted(forecast, key=lambda x: x[0]),
            estimated=sum(s.expected_amount for _, s in forecast),
            weeks=[
                [(d, days[d]) for d in week]
                for week in calendar.Calendar().monthdayscalendar(first.year, first.month)
            ],
            budgets=budgets,
            categories=BillCategory.choices,
        ),
    )


@login_required(login_url="/login/")
def library(request):
    if not request.home:
        return redirect("/settings/")
    query = request.GET.get("q", "").strip()
    rows = Bill.objects.filter(household=request.home).prefetch_related(
        "documents", "payments__receipt", "payments__paid_by"
    )
    if query:
        condition = (
            Q(provider_name__icontains=query)
            | Q(reference_number__icontains=query)
            | Q(documents__file_name__icontains=query)
            | Q(payments__receipt__file_name__icontains=query)
            | Q(payments__paid_by__username__icontains=query)
            | Q(payments__transaction_reference__icontains=query)
        )
        try:
            condition |= Q(amount=money(query)) | Q(payments__amount=money(query))
        except (InvalidOperation, ValidationError):
            pass
        if query.isdigit() and len(query) < 12:
            condition |= Q(pk=int(query))
        rows = rows.filter(condition)
    if request.GET.get("missing"):
        rows = rows.filter(payments__isnull=False, payments__receipt__isnull=True)
    if request.GET.get("date"):
        try:
            d = date.fromisoformat(request.GET["date"])
            rows = rows.filter(Q(due_date=d) | Q(payments__payment_date=d))
        except ValueError:
            messages.error(request, "Invalid date.")
    return render(
        request,
        "workspace/library.html",
        dict(
            query=query,
            household=request.home,
            page=Paginator(rows.distinct().order_by("-due_date", "-id"), 20).get_page(
                request.GET.get("page")
            ),
        ),
    )
