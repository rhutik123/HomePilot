from datetime import datetime

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.shortcuts import redirect, render

from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.households.models import Household, HouseholdMembership


@login_required(login_url="dashboard_web:login")
def audit_log_view(request):
    """
    Transparent household compliance and audit trail view.
    Displays all security, billing, extraction, and payment events.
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

    events = AuditEvent.objects.filter(household=active_household).select_related("actor")

    # Filters
    action_filter = request.GET.get("action", "").strip()
    actor_filter = request.GET.get("actor", "").strip()
    entity_filter = request.GET.get("entity_type", "").strip()
    date_from_str = request.GET.get("date_from", "").strip()
    date_to_str = request.GET.get("date_to", "").strip()

    if action_filter:
        events = events.filter(action=action_filter)
    if actor_filter:
        events = events.filter(actor_id=actor_filter)
    if entity_filter:
        events = events.filter(entity_type__iexact=entity_filter)
    if date_from_str:
        try:
            d_from = datetime.strptime(date_from_str, "%Y-%m-%d").date()
            events = events.filter(created_at__date__gte=d_from)
        except ValueError:
            pass
    if date_to_str:
        try:
            d_to = datetime.strptime(date_to_str, "%Y-%m-%d").date()
            events = events.filter(created_at__date__lte=d_to)
        except ValueError:
            pass

    events = events.order_by("-created_at")

    # Pagination
    paginator = Paginator(events, 25)
    page_number = request.GET.get("page")
    page_obj = paginator.get_page(page_number)

    members = User.objects.filter(household_memberships__household=active_household)
    entity_types = [
        "Bill",
        "Payment",
        "BillDocument",
        "Document",
        "RecurringSchedule",
        "Household",
        "User",
        "AIConversation",
    ]

    context = {
        "household": active_household,
        "events": page_obj,
        "page_obj": page_obj,
        "actions": AuditEvent.Action.choices,
        "selected_action": action_filter,
        "selected_actor": actor_filter,
        "selected_entity": entity_filter,
        "selected_date_from": date_from_str,
        "selected_date_to": date_to_str,
        "members": members,
        "entity_types": entity_types,
    }
    return render(request, "audit/index.html", context)
