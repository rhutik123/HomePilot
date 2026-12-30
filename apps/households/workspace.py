from datetime import timedelta
from zoneinfo import available_timezones

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.services import AuditService
from apps.bills.models import Bill
from apps.recurring.models import RecurringSchedule

from .models import (
    Household,
    HouseholdMembership,
    Invitation,
    Preferences,
    SchedulerHeartbeat,
)


def invite(request, home=None, data=None):
    home = home or request.home
    data = data if data is not None else request.POST
    if not home.is_owner(request.user):
        raise ValidationError("Only an owner can invite members.")
    ident = data.get("username_or_email", "").strip()
    member = (
        User.objects.filter(email__iexact=ident).first()
        if "@" in ident
        else User.objects.filter(username__iexact=ident).first()
    )
    if not member or not member.email or home.is_member(member):
        raise ValidationError("Choose a registered user outside this household.")
    if Invitation.objects.filter(
        household=home, email=member.email, state="pending", expires__gt=timezone.now()
    ).exists():
        raise ValidationError("An invitation is already pending.")
    role = data.get("role", "MEMBER")
    if role not in HouseholdMembership.Role.values:
        raise ValidationError("Choose a member or owner.")
    invitation = Invitation.objects.create(
        household=home,
        email=member.email,
        role=role,
        invited_by=request.user,
        expires=timezone.now() + timedelta(days=7),
    )
    AuditService.log(
        action="MEMBER_INVITED",
        actor=request.user,
        household=home,
        entity=invitation,
        description="Household invitation created.",
        metadata={"user_id": member.pk, "role": role},
    )
    return invitation


def assigned(home, user):
    return (
        Bill.objects.filter(household=home, assigned_to=user, outstanding_balance__gt=0).exists()
        or RecurringSchedule.objects.filter(household=home, assigned_to=user).exists()
    )


@transaction.atomic
def change(request):
    user, data, home = request.user, request.POST, request.home
    action = data.get("action")
    name = data.get("name", "").strip()
    if action == "profile":
        zone = data.get("zone")
        payday = int(data.get("payday", "1"))
        if zone not in available_timezones() or not 1 <= payday <= 31:
            raise ValidationError("Check timezone and payday.")
        user.first_name = data.get("first_name", "").strip()[:150]
        user.last_name = data.get("last_name", "").strip()[:150]
        user.save(update_fields=["first_name", "last_name"])
        Preferences.objects.update_or_create(user=user, defaults={"zone": zone, "payday": payday})
        return
    if action in ("create", "rename") and not 1 <= len(name) <= 150:
        raise ValidationError("Enter a household name.")
    if action == "create":
        home = Household.objects.create(name=name, created_by=user)
        HouseholdMembership.objects.create(user=user, household=home, role="OWNER")
    elif action in ("accept", "decline"):
        invitation = get_object_or_404(
            Invitation.objects.select_for_update(),
            pk=data.get("id"),
            email=user.email,
            state="pending",
            expires__gt=timezone.now(),
        )
        invitation.state = "accepted" if action == "accept" else "declined"
        invitation.save(update_fields=["state"])
        if action == "decline":
            return
        home = invitation.household
        if not home.is_owner(invitation.invited_by):
            raise ValidationError("This invitation needs to be renewed by an owner.")
        membership, created = HouseholdMembership.objects.get_or_create(
            user=user, household=home, defaults={"role": invitation.role}
        )
        if created:
            AuditService.log(
                action="MEMBER_ADDED",
                actor=user,
                household=home,
                entity=membership,
                description=f"{user.display_name} accepted an invitation",
                metadata={"user_id": user.pk},
            )
    elif action == "leave" and home:
        membership = get_object_or_404(HouseholdMembership, household=home, user=user)
        if membership.role == "OWNER" or user == home.created_by:
            raise ValidationError("Transfer ownership and step down first.")
        if assigned(home, user):
            raise ValidationError("Reassign open bills and schedules before leaving.")
        membership.delete()
        request.session.pop("active_household_id", None)
        return
    elif home and home.is_owner(user):
        if action == "rename":
            home.name = name
            home.save(update_fields=["name"])
        elif action == "handoff":
            home = Household.objects.select_for_update().get(pk=home.pk)
            other = get_object_or_404(home.memberships.exclude(user=user), pk=data.get("member"))
            other.role = "OWNER"
            other.save(update_fields=["role"])
            home.created_by = other.user
            home.save(update_fields=["created_by"])
            home.memberships.filter(user=user).update(role="MEMBER")
        elif action == "revoke":
            home.invitation_set.filter(pk=data.get("id"), state="pending").update(state="revoked")
        else:
            raise ValidationError("Invalid action.")
    else:
        raise ValidationError("Choose a household first.")
    request.session["active_household_id"] = home.pk
    AuditService.log(
        action="HOUSEHOLD_UPDATED",
        actor=user,
        household=home,
        entity=home,
        description=f"{user.display_name} · {action}",
    )


@login_required(login_url="/login/")
def workspace(request):
    if request.method == "POST":
        try:
            change(request)
            messages.success(request, "Changes saved.")
            if request.POST.get("action") in ("create", "accept"):
                return redirect(request.session.pop("resume_home", "/dashboard/"))
        except (ValueError, ValidationError) as exc:
            messages.error(
                request, " ".join(exc.messages) if isinstance(exc, ValidationError) else "Check the form."
            )
        return redirect("/settings/")
    home = request.home
    from shutil import which

    from django.conf import settings
    from django.db.models import Max

    from apps.reminders.models import NotificationDelivery

    return render(
        request,
        "workspace/settings.html",
        {
            "heartbeat": SchedulerHeartbeat.objects.filter(pk=1).first(),
            "services": " · ".join(
                [
                    settings.DATABASES["default"]["ENGINE"].split(".")[-1],
                    "Inline tasks" if settings.CELERY_TASK_ALWAYS_EAGER else "Worker required",
                    "OCR available" if which("tesseract") else "OCR unavailable",
                    "Assistant " + settings.AI_ASSISTANT_BACKEND,
                    "Email " + settings.MAILERS["default"]["BACKEND"].split(".")[-2]
                    if hasattr(settings, "MAILERS")
                    else "Check email settings",
                ]
            ),
            "deliveries": NotificationDelivery.objects.filter(bill__household=home, status="SUCCESS")
            .values("channel")
            .annotate(stamp=Max("created_at"))
            .values_list("channel", "stamp"),
            "zones": sorted(available_timezones()),
            "household": home,
            "owner": home and home.is_owner(request.user),
            "others": home.memberships.exclude(user=request.user).select_related("user") if home else [],
            "invitations": Invitation.objects.filter(
                email=request.user.email, state="pending", expires__gt=timezone.now()
            ).select_related("household"),
            "outgoing": Invitation.objects.filter(household=home).order_by("-id")[:25]
            if home and home.is_owner(request.user)
            else [],
        },
    )
