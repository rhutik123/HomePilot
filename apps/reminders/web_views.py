from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.db.models import Q
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from apps.audit.services import AuditService
from apps.reminders.models import (
    InAppNotification,
    NotificationDelivery,
    NotificationPreference,
)
from apps.reminders.services.channels.whatsapp import WhatsAppChannel


@login_required(login_url="dashboard_web:login")
def notifications_inbox_view(request):
    """
    In-app notification center inbox.
    Displays all alerts for the user, with filters for unread/all and mark-as-read actions.
    """
    user = request.user
    filter_status = request.GET.get("filter", "all")

    queryset = InAppNotification.objects.filter(bill__household=request.home, user=user).select_related(
        "bill", "reminder"
    )
    unread_count = InAppNotification.objects.filter(
        bill__household=request.home, user=user, is_read=False
    ).count()

    if filter_status == "unread":
        notifications = queryset.filter(is_read=False)
    else:
        notifications = queryset

    context = {
        "notifications": Paginator(notifications.order_by("-created_at"), 25).get_page(
            request.GET.get("page")
        ),
        "unread_count": unread_count,
        "filter_status": filter_status,
    }
    return render(request, "reminders/inbox.html", context)


@require_POST
@login_required(login_url="dashboard_web:login")
def notification_mark_read_view(request, notification_id):
    """Marks a single in-app alert as read."""
    notification = get_object_or_404(
        InAppNotification, id=notification_id, user=request.user, bill__household=request.home
    )
    notification.is_read = True
    notification.save(update_fields=["is_read"])
    messages.success(request, "Notification marked as read.")
    return redirect("dashboard_web:notifications-inbox")


@require_POST
@login_required(login_url="dashboard_web:login")
def notification_mark_all_read_view(request):
    """Marks all in-app alerts as read for the authenticated user."""
    count = InAppNotification.objects.filter(
        user=request.user, bill__household=request.home, is_read=False
    ).update(is_read=True)
    messages.success(request, f"Marked {count} notifications as read.")
    return redirect("dashboard_web:notifications-inbox")


@login_required(login_url="dashboard_web:login")
def notification_preferences_view(request):
    """
    Allows user to configure communication channels (Email, In-App, WhatsApp)
    and milestone scheduling preferences (7d, 3d, 1d, due date).
    """
    user = request.user
    prefs, _ = NotificationPreference.objects.get_or_create(
        user=user,
        defaults={
            "email_enabled": True,
            "in_app_enabled": True,
            "whatsapp_enabled": False,
            "remind_7_days_before": True,
            "remind_3_days_before": True,
            "remind_1_day_before": True,
            "remind_on_due_date": True,
        },
    )

    if request.method == "POST":
        email_enabled = "email_enabled" in request.POST
        in_app_enabled = "in_app_enabled" in request.POST
        whatsapp_enabled = "whatsapp_enabled" in request.POST
        whatsapp_phone = request.POST.get("whatsapp_phone_number", "").strip()

        remind_7_days_before = "remind_7_days_before" in request.POST
        remind_3_days_before = "remind_3_days_before" in request.POST
        remind_1_day_before = "remind_1_day_before" in request.POST
        remind_on_due_date = "remind_on_due_date" in request.POST

        # Validate phone if WhatsApp is enabled
        if whatsapp_enabled and not WhatsAppChannel.validate_phone_number(whatsapp_phone):
            messages.error(
                request,
                "WhatsApp is enabled, but the phone number is invalid. "
                "Please provide an E.164 formatted number (e.g. +919876543210 or +14155552671).",
            )
        else:
            prefs.email_enabled = email_enabled
            prefs.in_app_enabled = in_app_enabled
            prefs.whatsapp_enabled = whatsapp_enabled
            prefs.whatsapp_phone_number = whatsapp_phone
            prefs.remind_7_days_before = remind_7_days_before
            prefs.remind_3_days_before = remind_3_days_before
            prefs.remind_1_day_before = remind_1_day_before
            prefs.remind_on_due_date = remind_on_due_date
            prefs.save()

            AuditService.log(
                action="NOTIFICATION_PREFERENCES_UPDATED",
                actor=user,
                description=f"User '{user.username}' updated notification preferences.",
            )
            messages.success(request, "Notification preferences saved successfully.")
            return redirect("dashboard_web:notification-preferences")

    context = {
        "preferences": prefs,
    }
    return render(request, "reminders/preferences.html", context)


@login_required(login_url="dashboard_web:login")
def notification_deliveries_view(request):
    """
    Audit log of all multi-channel delivery attempts across the user's households.
    """
    user = request.user
    deliveries = (
        NotificationDelivery.objects.filter(Q(bill__household=request.home))
        .select_related("bill", "recipient", "reminder")
        .distinct()[:100]
    )

    context = {
        "deliveries": deliveries,
    }
    return render(request, "reminders/deliveries.html", context)
