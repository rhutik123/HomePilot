from datetime import datetime

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.db.models import Case, IntegerField, Q, Value, When
from django.shortcuts import redirect, render
from django.utils import timezone

from apps.ai.models import SpendingInsight
from apps.bills.ledger import dashboard
from apps.bills.models import Bill


def index_redirect_view(request):
    """Root URL redirects to dashboard if logged in, otherwise to login."""
    if request.user.is_authenticated:
        return redirect("dashboard_web:dashboard")
    return redirect("dashboard_web:login")


@login_required(login_url="dashboard_web:login")
def dashboard_view(request):
    """Main responsive household bills dashboard."""
    user = request.user
    today = timezone.localdate()

    if not request.home:
        return redirect("/settings/")
    context = dashboard(request.home, user)
    context.update(
        today=today,
        household=request.home,
        active_insights=SpendingInsight.objects.filter(household=request.home, is_dismissed=False).order_by(
            "-created_at"
        )[:3],
    )
    return render(request, "dashboard/index.html", context)


@login_required(login_url="dashboard_web:login")
def bills_list_view(request, preview=False):
    """View all bills with quick filtering."""
    user = request.user
    today = timezone.localdate()
    if not request.home:
        return redirect("/settings/")
    status_filter = request.GET.get("status", "ALL").upper()

    bills = Bill.objects.filter(household=request.home).select_related("household", "assigned_to").distinct()

    if status_filter in ("PENDING", "OVERDUE", "OPEN"):
        bills = bills.exclude(status="PAID").filter(outstanding_balance__gt=0)
        if status_filter == "PENDING":
            bills = bills.filter(due_date__gte=today)
        if status_filter == "OVERDUE":
            bills = bills.filter(due_date__lt=today)
    elif status_filter in ("PARTIALLY_PAID", "PAID"):
        bills = bills.filter(status=status_filter)
    query = request.GET.get("q", "").strip()
    if query:
        bills = bills.filter(
            Q(provider_name__icontains=query)
            | Q(reference_number__icontains=query)
            | Q(category__icontains=query)
            | Q(notes__icontains=query)
            | Q(documents__file_name__icontains=query)
            | Q(payments__transaction_reference__icontains=query)
            | Q(assigned_to__username__icontains=query)
        )
    who = request.GET.get("who", "")
    if who == "me":
        bills = bills.filter(assigned_to=user)
    elif who.isdigit():
        bills = bills.filter(assigned_to_id=who)
    for key, lookup in [("start", "due_date__gte"), ("end", "due_date__lte")]:
        if request.GET.get(key):
            try:
                bills = bills.filter(**{lookup: datetime.strptime(request.GET[key], "%Y-%m-%d").date()})
            except ValueError:
                messages.error(request, "Invalid date.")
    sort = request.GET.get("sort", "due")
    order = {
        "due": "due_date",
        "recent": "-due_date",
        "balance": "-outstanding_balance",
        "name": "provider_name",
    }
    bills = bills.annotate(
        rank=Case(When(status="PAID", then=Value(1)), default=Value(0), output_field=IntegerField())
    ).order_by("rank", order.get(sort, "due"), "pk")
    page = Paginator(bills, 20).get_page(request.GET.get("page"))
    if preview:
        from django.http import JsonResponse
        from .preview import rows

        request.session["bill_list"] = "/bills/" + ("?" + request.GET.urlencode() if request.GET else "")
        return JsonResponse(dict(rows=rows(page), count=page.paginator.count, pages=page.paginator.num_pages))
    request.session["bill_list"] = request.get_full_path()
    return render(
        request,
        "bills/list.html",
        dict(
            page=page,
            bills=page,
            current_status=status_filter,
            query=query,
            household=request.home,
            members=request.home.memberships.select_related("user"),
            today=today,
        ),
    )


@login_required(login_url="/login/")
def search(request):
    """Global navigation and household content search, with a read-only all-home view."""
    from django.db.models import Sum

    from apps.bills.models import BillDocument
    from apps.households.models import HouseholdMembership
    from apps.payments.models import Payment
    from apps.recurring.models import RecurringSchedule

    query = request.GET.get("q", "").strip()[:150]
    routes = {
        "Dashboard": "/dashboard/",
        "All bills": "/bills/",
        "Add bill": "/bills/upload/",
        "Calendar, budgets and payday": "/plan/",
        "Documents and receipts": "/library/",
        "Alerts and reminders": "/notifications/",
        "Reports and exports": "/reports/",
        "Profile and settings": "/settings/",
        "Household members": "/household/",
        "Spending insights": "/insights/",
        "AI assistant": "/assistant/",
        "Recurring bills": "/recurring/",
        "Audit history": "/audit/",
    }
    context = {
        "query": query,
        "routes": [(title, url) for title, url in routes.items() if query.casefold() in title.casefold()],
    }
    if request.GET.get("scope") == "all":
        homes = request.homes.annotate(
            balance=Sum("bills__outstanding_balance", filter=Q(bills__currency="INR"))
        )
        context.update(all_homes=homes, combined=sum(home.balance or 0 for home in homes))
    elif query and request.home:
        home = request.home
        context.update(
            results=Bill.objects.filter(household=home)
            .filter(
                Q(provider_name__icontains=query)
                | Q(reference_number__icontains=query)
                | Q(category__icontains=query)
                | Q(notes__icontains=query)
            )
            .order_by("-due_date")[:20],
            docs=BillDocument.objects.filter(household=home, file_name__icontains=query)[:20],
            payments=Payment.objects.filter(household=home)
            .filter(
                Q(transaction_reference__icontains=query)
                | Q(receipt__file_name__icontains=query)
                | Q(paid_by__username__icontains=query)
            )
            .select_related("bill")[:20],
            schedules=RecurringSchedule.objects.filter(household=home, provider_name__icontains=query)[:20],
            members=HouseholdMembership.objects.filter(household=home)
            .filter(
                Q(user__username__icontains=query)
                | Q(user__first_name__icontains=query)
                | Q(user__last_name__icontains=query)
            )
            .select_related("user")[:20],
        )
    return render(request, "workspace/search.html", context)
