from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.views.decorators.http import require_POST

from apps.audit.models import AuditEvent
from apps.audit.services import AuditService
from apps.households.models import HouseholdMembership
from apps.households.workspace import assigned, invite


@login_required(login_url="dashboard_web:login")
def household_view(request):
    """View and manage household members."""
    user = request.user
    memberships = (
        HouseholdMembership.objects.filter(user=user).select_related("household").order_by("-joined_at")
    )

    if not request.home:
        return redirect("/settings/")
    current_membership = memberships.get(household=request.home)

    request.session["active_household_id"] = current_membership.household.id
    household = current_membership.household
    is_owner = current_membership.role == HouseholdMembership.Role.OWNER
    members = household.memberships.select_related("user").order_by("-role", "joined_at")

    if request.method == "POST" and is_owner:
        try:
            invite(request)
            messages.success(request, "Invitation ready in their Settings for seven days.")
        except DjangoValidationError as exc:
            messages.error(request, " ".join(exc.messages))
        return redirect("/household/")

    context = {
        "household": household,
        "is_owner": is_owner,
        "members": members,
        "all_memberships": memberships,
        "current_membership": current_membership,
    }
    return render(request, "households/index.html", context)


@login_required(login_url="dashboard_web:login")
@require_POST
def household_change_role_web(request, membership_id):
    """
    Changes a member's role (OWNER <-> MEMBER).
    Enforces authorization: caller must be an OWNER in that household.
    Guards against removing the last owner.
    """
    user = request.user
    membership = get_object_or_404(
        HouseholdMembership.objects.select_related("household", "user"),
        id=membership_id,
        household=request.home,
    )
    household = membership.household

    if not household.is_owner(user):
        messages.error(request, "Only household owners can change member roles.")
        return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")

    new_role = request.POST.get("role")
    if new_role not in (HouseholdMembership.Role.OWNER, HouseholdMembership.Role.MEMBER):
        messages.error(request, "Invalid role selected.")
        return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")

    # Guard: If demoting an owner, ensure at least one other owner remains
    if membership.role == HouseholdMembership.Role.OWNER and new_role == HouseholdMembership.Role.MEMBER:
        owner_count = HouseholdMembership.objects.filter(
            household=household,
            role=HouseholdMembership.Role.OWNER,
        ).count()
        if owner_count <= 1:
            messages.error(
                request, "Cannot demote the only owner of this household. Promote another member first."
            )
            return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")

    old_role = membership.role
    membership.role = new_role
    membership.save(update_fields=["role"])

    AuditService.log(
        action=AuditEvent.Action.ROLE_CHANGED,
        actor=user,
        household=household,
        entity=membership,
        description=f"Changed role of {membership.user.display_name} from {old_role} to {new_role}.",
        metadata={"old_role": old_role, "new_role": new_role, "member_id": membership.user.id},
    )

    messages.success(request, f"Updated role for {membership.user.display_name} to {new_role}.")
    return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")


@login_required(login_url="dashboard_web:login")
@require_POST
def household_remove_member_web(request, membership_id):
    """
    Removes a member from a household.
    Enforces authorization: caller must be an OWNER in that household.
    Guards against removing the last owner.
    Never deletes the user account, only the membership link.
    """
    user = request.user
    membership = get_object_or_404(
        HouseholdMembership.objects.select_related("household", "user"),
        id=membership_id,
        household=request.home,
    )
    household = membership.household

    if not household.is_owner(user):
        messages.error(request, "Only household owners can remove members.")
        return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")

    # Guard: Cannot remove the last owner
    if membership.role == HouseholdMembership.Role.OWNER:
        owner_count = HouseholdMembership.objects.filter(
            household=household,
            role=HouseholdMembership.Role.OWNER,
        ).count()
        if owner_count <= 1:
            messages.error(
                request, "Cannot remove the only owner of this household. Transfer ownership first."
            )
            return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")

    if assigned(household, membership.user) or membership.user == household.created_by:
        messages.error(request, "Reassign open bills, schedules and ownership before removal.")
        return redirect("/household/")
    target_user_name = membership.user.display_name
    target_user_id = membership.user.id

    membership.delete()

    AuditService.log(
        action=AuditEvent.Action.MEMBER_REMOVED,
        actor=user,
        household=household,
        entity=None,
        description=f"Removed {target_user_name} from household '{household.name}'.",
        metadata={"removed_user_id": target_user_id, "removed_user_name": target_user_name},
    )

    messages.success(request, f"Removed {target_user_name} from '{household.name}'.")
    return redirect(f"{reverse('dashboard_web:household')}?household={household.id}")
