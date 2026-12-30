"""Financial rules shared by web, services and API."""

from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import DecimalValidator
from django.db.models import Sum
from django.utils import timezone

from apps.bills.models import Bill, BillStatus


def money(value):
    from decimal import InvalidOperation

    try:
        amount = Decimal(str(value))
    except InvalidOperation:
        raise ValidationError("Enter a valid amount.")
    if not amount.is_finite():
        raise ValidationError("Enter a finite amount.")
    DecimalValidator(10, 2)(amount)
    return amount


def inr(code):
    if not isinstance(code, str) or (code or "INR").strip().upper() != "INR":
        raise ValidationError("Only INR bills are supported. Check the original currency.")
    return "INR"


def monthly(schedule):
    months = {"MONTHLY": 1, "QUARTERLY": 3, "YEARLY": 12}[schedule.frequency]
    return schedule.expected_amount / (months * max(1, schedule.interval_count))


def dashboard(household, user):
    today = timezone.localdate()
    bills = Bill.objects.filter(household=household, currency="INR").select_related(
        "household", "assigned_to", "uploaded_by"
    )
    open_bills = (
        bills.exclude(status=BillStatus.PAID).filter(outstanding_balance__gt=0).order_by("due_date", "id")
    )
    upcoming = open_bills.filter(due_date__gte=today)
    overdue = open_bills.filter(due_date__lt=today)
    paid = bills.filter(status=BillStatus.PAID).order_by("-paid_at", "-updated_at")
    assigned = open_bills.filter(assigned_to=user)
    from django.db.models import Count, Q

    active = Q(outstanding_balance__gt=0) & ~Q(status=BillStatus.PAID)
    expressions = {"assigned_to_me_count": Count("pk", filter=active & Q(assigned_to=user))}
    for name, condition in (
        ("pending", active & Q(due_date__gte=today)),
        ("overdue", active & Q(due_date__lt=today)),
        ("paid", Q(status=BillStatus.PAID)),
    ):
        expressions[name + "_count"] = Count("pk", filter=condition)
        expressions[name + "_total"] = Sum(
            "amount" if name == "paid" else "outstanding_balance", filter=condition
        )
    metrics = {
        key: value if key.endswith("_count") else f"{value or 0:.2f}"
        for key, value in bills.aggregate(**expressions).items()
    }
    metrics["open_total"] = str(Decimal(metrics["pending_total"]) + Decimal(metrics["overdue_total"]))
    return dict(
        metrics=metrics,
        upcoming_bills=upcoming[:5],
        overdue_bills=overdue[:5],
        recently_paid=paid[:5],
        assigned_to_me=assigned[:5],
        next_bills=open_bills[:6],
    )


def payment_totals(payments):
    """Restate adjustments against the original payment date, including later reversals."""
    from apps.payments.models import PaymentAdjustment

    gross = payments.aggregate(value=Sum("amount"))["value"] or Decimal("0.00")
    adjustments = PaymentAdjustment.objects.filter(payment__in=payments).aggregate(value=Sum("amount"))[
        "value"
    ] or Decimal("0.00")
    return gross, adjustments, gross + adjustments
