import logging

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.paginator import Paginator
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from apps.ai.models import AIConversation, SpendingInsight
from apps.ai.services.assistant import AIAssistantService
from apps.ai.services.spending_insights_service import SpendingInsightsService
from apps.audit.models import AuditEvent
from apps.audit.services import AuditService
from apps.households.models import Household

logger = logging.getLogger(__name__)


@login_required(login_url="dashboard_web:login")
def spending_insights_view(request):
    """
    Household AI Spending Insights & Intelligence View.
    Calculates deterministic financial analytics in Django/Postgres,
    and displays structured executive narratives, category trends,
    provider rate increases, and forecast projections.
    """
    user = request.user
    household_id = request.GET.get("household")

    if household_id:
        household = get_object_or_404(Household, id=household_id, memberships__user=user)
    else:
        household = request.home
        if not household:
            messages.warning(request, "Please create or join a household to view spending insights.")
            return redirect("dashboard_web:dashboard")

    # Fetch active insights for this household
    active_insights = SpendingInsight.objects.filter(household=household, is_dismissed=False).order_by(
        "-created_at"
    )

    # Compute full deterministic spending summary
    summary_data = SpendingInsightsService.get_full_spending_summary(household)

    # Generate or fetch executive AI explanation
    ai_narrative = SpendingInsightsService.generate_ai_explanation(summary_data, household, user=user)

    context = {
        "household": household,
        "summary": summary_data,
        "ai_narrative": ai_narrative,
        "active_insights": active_insights,
    }
    return render(request, "ai/insights.html", context)


@require_POST
@login_required(login_url="dashboard_web:login")
def dismiss_spending_insight_web(request, insight_id):
    """Dismisses an active spending insight."""
    insight = get_object_or_404(
        SpendingInsight,
        id=insight_id,
        household=request.home,
    )
    insight.is_dismissed = True
    insight.save(update_fields=["is_dismissed"])
    messages.success(request, f"Insight '{insight.title}' dismissed.")
    return redirect("dashboard_web:spending-insights")


@require_POST
@login_required(login_url="dashboard_web:login")
def generate_spending_insights_web(request):
    """Manually triggers anomaly and trend analysis for user's household."""
    household_id = request.POST.get("household_id")
    if household_id:
        household = get_object_or_404(Household, id=household_id, memberships__user=request.user)
    else:
        household = request.home

    if household:
        new_insights = SpendingInsightsService.detect_and_save_insights(household)
        messages.success(request, f"Spending analysis complete! {len(new_insights)} new insights discovered.")
    return redirect("dashboard_web:spending-insights")


@login_required(login_url="dashboard_web:login")
def ai_assistant_view(request, conversation_id=None):
    """
    Conversational AI Assistant interface for household bills.
    Enforces household permissions, displays multi-turn chat history,
    and shows controlled backend tool execution badges.
    """
    user = request.user
    user_households = Household.objects.filter(memberships__user=user)

    if not user_households.exists():
        messages.warning(request, "Please create or join a household to chat with HomePilot AI Assistant.")
        return redirect("dashboard_web:dashboard")

    household_id = request.GET.get("household")
    if household_id:
        household = get_object_or_404(user_households, id=household_id)
    else:
        household = request.home

    # User's conversations for this household
    conversations = AIConversation.objects.filter(
        household=household,
        user=user,
    ).order_by("-updated_at")

    if conversation_id:
        active_conversation = get_object_or_404(
            AIConversation,
            id=conversation_id,
            household=household,
        )
        if active_conversation.user != user and not household.is_owner(user):
            messages.error(request, "You do not have permission to access this conversation.")
            return redirect("dashboard_web:ai-assistant")
    else:
        active_conversation = conversations.first()
        if not active_conversation:
            active_conversation = AIConversation.objects.create(
                household=household,
                user=user,
                title="Household Bill Assistant",
            )
            conversations = AIConversation.objects.filter(household=household, user=user)

    history = active_conversation.messages.prefetch_related("tool_executions").order_by("-created_at", "-pk")
    history_page = Paginator(history, 40).get_page(request.GET.get("page"))
    chat_messages = list(reversed(history_page.object_list))
    from django.conf import settings

    context = {
        "household": household,
        "all_households": user_households,
        "conversations": conversations,
        "active_conversation": active_conversation,
        "chat_messages": chat_messages,
        "history_page": history_page,
        "assistant_mode": settings.AI_ASSISTANT_BACKEND,
    }
    return render(request, "ai/assistant.html", context)


@require_POST
@login_required(login_url="dashboard_web:login")
def ai_assistant_send_message_web(request, conversation_id):
    """
    Receives user prompt from web form, executes controlled tools within
    the household boundary, and records assistant response.
    """
    user = request.user
    conversation = get_object_or_404(
        AIConversation.objects.select_related("household"),
        id=conversation_id,
        household=request.home,
    )

    if conversation.user != user and not conversation.household.is_owner(user):
        messages.error(request, "You do not have permission to post messages to this conversation.")
        return redirect("dashboard_web:ai-assistant")

    prompt = request.POST.get("prompt", "").strip()
    if not prompt:
        messages.warning(request, "Please enter a message or question.")
        return redirect("dashboard_web:ai-assistant-conversation", conversation_id=conversation.id)

    try:
        assistant_msg, tool_executions = AIAssistantService.send_message(
            conversation=conversation,
            user=user,
            prompt=prompt,
        )
    except Exception as exc:
        logger.exception(f"Error in assistant chat: {exc}")
        messages.error(request, f"Could not process assistant request: {str(exc)}")

    return redirect("dashboard_web:ai-assistant-conversation", conversation_id=conversation.id)


@require_POST
@login_required(login_url="dashboard_web:login")
def ai_assistant_new_conversation_web(request):
    """Creates a new conversational thread for the household."""
    user = request.user
    household_id = request.POST.get("household_id")
    if household_id:
        household = get_object_or_404(Household, id=household_id, memberships__user=user)
    else:
        household = request.home

    if not household:
        messages.warning(request, "Household not found.")
        return redirect("dashboard_web:dashboard")

    count = AIConversation.objects.filter(household=household, user=user).count()
    new_conv = AIConversation.objects.create(
        household=household,
        user=user,
        title=f"Chat #{count + 1}",
    )
    return redirect("dashboard_web:ai-assistant-conversation", conversation_id=new_conv.id)


@login_required(login_url="dashboard_web:login")
@require_POST
def ai_assistant_delete_conversation_web(request, conversation_id):
    """
    Deletes an AI conversation thread.
    Enforces authorization: User must be creator or household owner.
    Logs AuditEvent.Action.CONVERSATION_DELETED.
    """
    user = request.user
    conversation = get_object_or_404(
        AIConversation.objects.select_related("household", "user"),
        id=conversation_id,
        household=request.home,
    )

    if conversation.user != user and not conversation.household.is_owner(user):
        messages.error(request, "You do not have permission to delete this conversation.")
        return redirect("dashboard_web:ai-assistant-conversation", conversation_id=conversation.id)

    title = conversation.title
    household = conversation.household
    conv_id_str = str(conversation.id)

    AuditService.log(
        action=AuditEvent.Action.CONVERSATION_DELETED,
        actor=user,
        household=household,
        entity=conversation,
        description=f"AI conversation '{title}' deleted by {user.display_name}.",
        metadata={"conversation_id": conv_id_str, "title": title},
    )

    conversation.delete()
    messages.success(request, f"Conversation '{title}' deleted successfully.")
    return redirect("dashboard_web:ai-assistant")
