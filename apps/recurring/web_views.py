from datetime import datetime
from decimal import Decimal

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from apps.accounts.models import User
from apps.bills.ledger import monthly
from apps.bills.models import BillCategory
from apps.households.models import Household, HouseholdMembership
from apps.recurring.models import RecurrenceFrequency, RecurringSchedule
from apps.recurring.services.schedule_service import (
    RecurringScheduleService,
    calculate_next_due_date,
)


@login_required(login_url="dashboard_web:login")
def recurring_schedules_list_view(request):
    """
    Overview of household recurring bill schedules (subscriptions and periodic utilities).
    Supports pausing, resuming, triggering, and catch-up operations.
    """
    user = request.user
    active_household_id = request.session.get("active_household_id")
    memberships = HouseholdMembership.objects.filter(user=user).select_related("household")

    if not memberships.exists():
        messages.warning(request, "Please create or join a household first.")
        return redirect("dashboard_web:household")

    active_household = None
    if active_household_id:
        active_household = Household.objects.filter(id=active_household_id, memberships__user=user).first()
    if not active_household:
        active_household = memberships.first().household
        request.session["active_household_id"] = active_household.id

    if request.method == "POST":
        action = request.POST.get("action")
        schedule_id = request.POST.get("schedule_id")
        schedule = get_object_or_404(RecurringSchedule, id=schedule_id, household=active_household)

        try:
            if action == "skip":
                from django.db import transaction

                with transaction.atomic():
                    schedule = RecurringSchedule.objects.select_for_update().get(pk=schedule.pk)
                    if request.POST.get("due") != schedule.next_due_date.isoformat():
                        raise ValueError("Schedule changed. Refresh first.")
                    schedule.next_due_date = calculate_next_due_date(
                        schedule.next_due_date,
                        schedule.frequency,
                        schedule.interval_count,
                        schedule.day_of_month,
                    )
                    schedule.save(update_fields=["next_due_date"])
                    messages.success(request, "Skipped one cycle.")
            elif action == "pause":
                RecurringScheduleService.pause_schedule(schedule, user)
                messages.success(request, f"Schedule for '{schedule.provider_name}' has been paused.")
            elif action == "resume":
                RecurringScheduleService.resume_schedule(schedule, user)
                messages.success(request, f"Schedule for '{schedule.provider_name}' has been resumed.")
            elif action == "trigger":
                if schedule.variable and request.POST.get("confirm_estimate") != "yes":
                    raise ValueError("Confirm the actual amount or link the invoice from a bill.")
                if request.POST.get("due") and request.POST["due"] != schedule.next_due_date.isoformat():
                    raise ValueError("This cycle already changed.")
                _, bill = RecurringScheduleService.trigger_occurrence(schedule, user)
                messages.success(
                    request,
                    f"Generated bill '{bill.provider_name}' (₹{bill.amount}) for period {bill.billing_period}!",
                )
            elif action == "catch_up":
                bills = RecurringScheduleService.catch_up_missed_occurrences(schedule, user)
                messages.success(
                    request, f"Generated {len(bills)} catch-up bills for '{schedule.provider_name}'."
                )
        except Exception as e:
            messages.error(request, f"Action failed: {str(e)}")

        return redirect("dashboard_web:recurring-list")

    filter_status = request.GET.get("status", "ALL").upper()
    schedules = (
        RecurringSchedule.objects.filter(household=active_household)
        .select_related("assigned_to", "created_by")
        .prefetch_related("occurrences__bill")
        .order_by("next_due_date")
    )

    if filter_status == "ACTIVE":
        schedules = schedules.filter(is_active=True)
    elif filter_status == "PAUSED":
        schedules = schedules.filter(is_active=False)

    active_count = RecurringSchedule.objects.filter(household=active_household, is_active=True).count()
    paused_count = RecurringSchedule.objects.filter(household=active_household, is_active=False).count()

    # Calculate estimated monthly commitment
    monthly_sum = Decimal("0.00")
    for s in RecurringSchedule.objects.filter(household=active_household, is_active=True):
        if not s.end_date or s.next_due_date <= s.end_date:
            monthly_sum += monthly(s)

    missed_list = RecurringScheduleService.detect_missed_schedules(active_household)

    context = {
        "schedules": schedules,
        "filter_status": filter_status,
        "active_count": active_count,
        "paused_count": paused_count,
        "monthly_estimate": round(monthly_sum, 2),
        "missed_schedules": missed_list,
        "household": active_household,
        "today": timezone.localdate(),
    }
    return render(request, "recurring/list.html", context)


@login_required(login_url="dashboard_web:login")
def recurring_schedule_form_view(request, schedule_id=None):
    """Create or edit a recurring bill schedule."""
    user = request.user
    active_household_id = request.session.get("active_household_id")
    household = (
        Household.objects.filter(id=active_household_id, memberships__user=user).first() or request.home
    )

    if not household:
        messages.warning(request, "Please create or join a household first.")
        return redirect("dashboard_web:household")

    schedule = None
    if schedule_id:
        schedule = get_object_or_404(RecurringSchedule, id=schedule_id, household=household)

    members = User.objects.filter(household_memberships__household=household)

    if request.method == "POST":
        provider_name = request.POST.get("provider_name", "").strip()
        category = request.POST.get("category", BillCategory.OTHER)
        expected_amount_str = request.POST.get("expected_amount")
        frequency = request.POST.get("frequency", RecurrenceFrequency.MONTHLY)
        interval_count = request.POST.get("interval_count", "1")
        day_of_month = request.POST.get("day_of_month", "1")
        next_due_date_str = request.POST.get("next_due_date")
        assigned_to_id = request.POST.get("assigned_to")
        is_active = request.POST.get("is_active") == "on"
        notes = request.POST.get("notes", "").strip()

        assigned_to = None
        if assigned_to_id:
            assigned_to = members.filter(id=assigned_to_id).first()

        next_due_date = None
        if next_due_date_str:
            try:
                next_due_date = datetime.strptime(next_due_date_str, "%Y-%m-%d").date()
            except Exception:
                pass

        try:
            end = request.POST.get("end_date")
            end_date = datetime.strptime(end, "%Y-%m-%d").date() if end else None
            if end_date and next_due_date and end_date < next_due_date:
                raise ValueError("End date is before the next bill.")
            if not next_due_date:
                raise ValueError("Choose a valid next due date.")
            amt = Decimal(expected_amount_str)
            if schedule:
                RecurringScheduleService.update_schedule(
                    schedule=schedule,
                    user=user,
                    provider_name=provider_name,
                    category=category,
                    expected_amount=amt,
                    frequency=frequency,
                    next_due_date=next_due_date,
                    day_of_month=int(day_of_month),
                    interval_count=int(interval_count),
                    assigned_to=assigned_to or "",
                    is_active=is_active,
                    notes=notes,
                )
                messages.success(
                    request, f"Recurring schedule for '{schedule.provider_name}' updated successfully."
                )
            else:
                schedule = RecurringScheduleService.create_schedule(
                    household=household,
                    created_by=user,
                    provider_name=provider_name,
                    category=category,
                    expected_amount=amt,
                    frequency=frequency,
                    next_due_date=next_due_date,
                    day_of_month=int(day_of_month),
                    interval_count=int(interval_count),
                    assigned_to=assigned_to,
                    is_active=is_active,
                    notes=notes,
                )
                messages.success(
                    request, f"Recurring schedule for '{schedule.provider_name}' created successfully!"
                )
            schedule.variable = bool(request.POST.get("variable"))
            schedule.end_date = end_date
            schedule.save(update_fields=["variable", "end_date"])
            return redirect("dashboard_web:recurring-detail", schedule_id=schedule.id)

        except Exception as e:
            messages.error(request, f"Could not save recurring schedule: {str(e)}")

    context = {
        "schedule": schedule,
        "categories": BillCategory.choices,
        "frequencies": RecurrenceFrequency.choices,
        "members": members,
        "household": household,
        "today": timezone.localdate(),
    }
    return render(request, "recurring/form.html", context)


@login_required(login_url="dashboard_web:login")
def recurring_schedule_detail_view(request, schedule_id):
    """Inspect schedule configuration and historical generated bill occurrences."""
    user = request.user
    schedule = get_object_or_404(
        RecurringSchedule.objects.select_related("household", "assigned_to", "created_by").prefetch_related(
            "occurrences__bill"
        ),
        id=schedule_id,
        household=request.home,
    )

    occurrences = schedule.occurrences.select_related("bill").order_by("-generated_at")

    context = {
        "schedule": schedule,
        "occurrences": occurrences,
        "today": timezone.localdate(),
    }
    return render(request, "recurring/detail.html", context)
