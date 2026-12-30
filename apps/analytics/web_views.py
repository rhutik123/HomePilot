from datetime import datetime, timedelta

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from apps.analytics.services.analytics_service import AnalyticsService
from apps.analytics.services.export_csv import CSVReportExporter
from apps.analytics.services.export_pdf import PDFReportExporter
from apps.households.models import Household


@login_required(login_url="dashboard_web:login")
def reports_view(request):
    """
    Household Analytics & Reports Hub.
    Presents interactive summaries for monthly spending, category distribution,
    provider trends, obligations, recurring expenses, and exports to CSV/PDF.
    """
    user = request.user
    user_households = Household.objects.filter(memberships__user=user)

    if not user_households.exists():
        messages.warning(request, "Please create or join a household to view financial reports.")
        return redirect("dashboard_web:dashboard")

    household_id = request.GET.get("household")
    if household_id:
        household = get_object_or_404(user_households, id=household_id)
    else:
        household = request.home

    today = timezone.localdate()
    preset = request.GET.get("preset", "last_6_months")

    date_from = None
    date_to = None

    date_from_str = request.GET.get("date_from")
    date_to_str = request.GET.get("date_to")

    if date_from_str:
        try:
            date_from = datetime.strptime(date_from_str.strip(), "%Y-%m-%d").date()
        except ValueError:
            date_from = None

    if date_to_str:
        try:
            date_to = datetime.strptime(date_to_str.strip(), "%Y-%m-%d").date()
        except ValueError:
            date_to = None

    if date_from or date_to:
        preset = "custom"
    if (
        (date_from_str and not date_from)
        or (date_to_str and not date_to)
        or (date_from and date_to and date_from > date_to)
    ):
        messages.error(request, "Choose a valid start date before the end date.")
        return redirect("dashboard_web:reports")
    # Apply presets if custom dates not provided
    if not date_from and not date_to:
        if preset == "this_month":
            date_from = today.replace(day=1)
            date_to = today
        elif preset == "last_3_months":
            date_from = today - timedelta(days=90)
            date_to = today
        elif preset == "this_year":
            date_from = today.replace(month=1, day=1)
            date_to = today
        else:  # default: last_6_months
            preset = "last_6_months"
            date_from = today - timedelta(days=180)
            date_to = today

    # Calculate analytical metrics
    overview = AnalyticsService.get_overview_metrics(household, date_from, date_to)
    categories = AnalyticsService.get_category_metrics(household, date_from, date_to)
    providers = AnalyticsService.get_provider_metrics(household, date_from, date_to)
    trends = AnalyticsService.get_spending_trends(household, months=6)
    recurring = AnalyticsService.get_recurring_metrics(household)
    obligations = AnalyticsService.get_obligations_metrics(household)
    payments_data = AnalyticsService.get_payments_metrics(household, date_from, date_to, limit=8)

    context = {
        "household": household,
        "all_households": user_households,
        "preset": preset,
        "date_from": date_from.isoformat() if date_from else "",
        "date_to": date_to.isoformat() if date_to else "",
        "overview": overview,
        "categories": categories,
        "providers": providers,
        "trends": trends,
        "recurring": recurring,
        "obligations": obligations,
        "payments_data": payments_data,
    }
    return render(request, "analytics/reports.html", context)


@login_required(login_url="dashboard_web:login")
def export_report_web(request):
    """
    Downloads household financial statements in PDF or CSV format.
    Strictly enforces household tenant authorization.
    """
    user = request.user
    household_id = request.GET.get("household")
    if household_id:
        household = get_object_or_404(Household, id=household_id, memberships__user=user)
    else:
        household = request.home

    if not household:
        messages.error(request, "Household not found.")
        return redirect("dashboard_web:dashboard")

    export_format = request.GET.get("format", "pdf").lower().strip()
    report_type = request.GET.get("type", "statement").lower().strip()

    date_from = None
    date_to = None
    date_from_str = request.GET.get("date_from")
    date_to_str = request.GET.get("date_to")

    if date_from_str:
        try:
            date_from = datetime.strptime(date_from_str.strip(), "%Y-%m-%d").date()
        except ValueError:
            pass

    if date_to_str:
        try:
            date_to = datetime.strptime(date_to_str.strip(), "%Y-%m-%d").date()
        except ValueError:
            pass

    if (
        (date_from_str and not date_from)
        or (date_to_str and not date_to)
        or (date_from and date_to and date_from > date_to)
    ):
        from django.http import HttpResponseBadRequest

        return HttpResponseBadRequest("Invalid report range")
    if export_format == "csv":
        if report_type == "payments":
            return CSVReportExporter.export_payments_csv(household, date_from, date_to)
        elif report_type == "recurring":
            return CSVReportExporter.export_recurring_csv(household)
        elif report_type == "overdue":
            return CSVReportExporter.export_overdue_bills_csv(household)
        elif report_type == "upcoming":
            try:
                days = int(request.GET.get("days", 30))
            except ValueError:
                days = 30
            return CSVReportExporter.export_upcoming_obligations_csv(household, days=days)
        else:
            category = request.GET.get("category")
            bill_status = request.GET.get("status")
            return CSVReportExporter.export_bills_csv(
                household=household,
                date_from=date_from,
                date_to=date_to,
                category=category,
                status=bill_status,
            )
    else:
        # PDF format
        if report_type == "payments":
            return PDFReportExporter.export_payments_statement_pdf(household, date_from, date_to)
        else:
            return PDFReportExporter.export_financial_statement_pdf(household, date_from, date_to)
