from django.contrib.auth import views as auth
from django.urls import path

from apps.accounts.web_views import web_login_view, web_logout_view, web_register_view
from apps.ai.web_views import (
    ai_assistant_delete_conversation_web,
    ai_assistant_new_conversation_web,
    ai_assistant_send_message_web,
    ai_assistant_view,
    dismiss_spending_insight_web,
    generate_spending_insights_web,
    spending_insights_view,
)
from apps.analytics.web_views import export_report_web, reports_view
from apps.audit.web_views import audit_log_view
from apps.bills.web_views import (
    bill_detail_view,
    bill_edit_view,
    bill_upload_view,
    delete_bill_document_web,
    download_payment_receipt_view,
    mark_bill_paid_web,
    retry_document_extraction_web,
)
from apps.bills.workspace import bill_tools, library, plan
from apps.dashboard.preview import workspace as preview
from apps.dashboard.web_views import (
    bills_list_view,
    dashboard_view,
    index_redirect_view,
    search,
)
from apps.households.web_views import (
    household_change_role_web,
    household_remove_member_web,
    household_view,
)
from apps.households.workspace import workspace
from apps.recurring.web_views import (
    recurring_schedule_detail_view,
    recurring_schedule_form_view,
    recurring_schedules_list_view,
)
from apps.reminders.web_views import (
    notification_deliveries_view,
    notification_mark_all_read_view,
    notification_mark_read_view,
    notification_preferences_view,
    notifications_inbox_view,
)

app_name = "dashboard_web"


urlpatterns = [
    path("preview/", preview),
    path("preview/data/bills/", bills_list_view, {"preview": True}),
    path("preview/data/bills/<int:bill_id>/", bill_detail_view, {"preview": True}),
    path("preview/data/upload/", bill_upload_view, {"preview": True}),
    path("preview/<path:path>", preview),
    path("search/", search, name="search"),
    path("settings/", workspace, name="workspace"),
    path("plan/", plan, name="plan"),
    path("library/", library, name="library"),
    path("bills/<int:bill_id>/tools/", bill_tools, name="bill-tools"),
    path(
        "reset/",
        auth.PasswordResetView.as_view(
            template_name="workspace/reset.html",
            email_template_name="workspace/reset_email.txt",
            success_url="/reset/sent/",
        ),
        name="reset",
    ),
    path(
        "reset/sent/",
        auth.PasswordResetDoneView.as_view(template_name="workspace/reset.html"),
        name="reset-sent",
    ),
    path(
        "reset/complete/",
        auth.PasswordResetCompleteView.as_view(template_name="workspace/reset.html"),
        name="reset-complete",
    ),
    path(
        "reset/<uidb64>/<token>/",
        auth.PasswordResetConfirmView.as_view(
            template_name="workspace/reset.html", success_url="/reset/complete/"
        ),
        name="reset-confirm",
    ),
    path("", index_redirect_view, name="index"),
    path("dashboard/", dashboard_view, name="dashboard"),
    path("bills/", bills_list_view, name="bills-list"),
    path("bills/upload/", bill_upload_view, name="bill-upload"),
    path("bills/documents/<int:doc_id>/delete/", delete_bill_document_web, name="bill-document-delete"),
    path("bills/documents/<int:doc_id>/retry/", retry_document_extraction_web, name="bill-document-retry"),
    path("bills/<int:bill_id>/", bill_detail_view, name="bill-detail"),
    path("bills/<int:bill_id>/edit/", bill_edit_view, name="bill-edit"),
    path("bills/<int:bill_id>/mark-paid/", mark_bill_paid_web, name="mark-paid"),
    path(
        "payments/<int:payment_id>/receipt/", download_payment_receipt_view, name="payment-receipt-download"
    ),
    path("recurring/", recurring_schedules_list_view, name="recurring-list"),
    path("recurring/create/", recurring_schedule_form_view, name="recurring-create"),
    path("recurring/<int:schedule_id>/", recurring_schedule_detail_view, name="recurring-detail"),
    path("recurring/<int:schedule_id>/edit/", recurring_schedule_form_view, name="recurring-edit"),
    path("notifications/", notifications_inbox_view, name="notifications-inbox"),
    path(
        "notifications/<int:notification_id>/read/",
        notification_mark_read_view,
        name="notification-mark-read",
    ),
    path("notifications/mark-all-read/", notification_mark_all_read_view, name="notification-mark-all-read"),
    path("notifications/preferences/", notification_preferences_view, name="notification-preferences"),
    path("notifications/deliveries/", notification_deliveries_view, name="notification-deliveries"),
    path("insights/", spending_insights_view, name="spending-insights"),
    path("insights/<int:insight_id>/dismiss/", dismiss_spending_insight_web, name="dismiss-insight"),
    path("insights/generate/", generate_spending_insights_web, name="generate-insights"),
    path("assistant/draft/", preview, name="assistant-draft"),
    path("assistant/", ai_assistant_view, name="ai-assistant"),
    path(
        "assistant/conversations/<int:conversation_id>/", ai_assistant_view, name="ai-assistant-conversation"
    ),
    path(
        "assistant/conversations/<int:conversation_id>/send/",
        ai_assistant_send_message_web,
        name="ai-assistant-send",
    ),
    path(
        "assistant/conversations/<int:conversation_id>/delete/",
        ai_assistant_delete_conversation_web,
        name="ai-assistant-delete",
    ),
    path("assistant/new/", ai_assistant_new_conversation_web, name="ai-assistant-new"),
    path("reports/", reports_view, name="reports"),
    path("reports/export/", export_report_web, name="report-export"),
    path("audit/", audit_log_view, name="audit-log"),
    path("household/", household_view, name="household"),
    path(
        "household/members/<int:membership_id>/change-role/",
        household_change_role_web,
        name="household-change-role",
    ),
    path(
        "household/members/<int:membership_id>/remove/",
        household_remove_member_web,
        name="household-remove-member",
    ),
    path("login/", web_login_view, name="login"),
    path("logout/", web_logout_view, name="logout"),
    path("register/", web_register_view, name="register"),
]
