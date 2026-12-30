"""The selected home is always revalidated against current memberships."""

from django.http import HttpResponse
from django.shortcuts import get_object_or_404

from .models import Household


def selected(request):
    homes = Household.objects.filter(memberships__user=request.user)
    explicit = request.GET.get("household")
    if explicit:
        if not explicit.isdigit():
            from django.http import Http404

            raise Http404
        return get_object_or_404(homes, pk=explicit)
    current = request.session.get("active_household_id")
    return (homes.filter(pk=current).first() if current else None) or homes.first()


class HouseholdContext:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        from django.utils import timezone

        from apps.audit.services import audit_operation

        with timezone.override(None), audit_operation():
            return self.get_response(request)

    def process_view(self, request, view, args, kwargs):
        if request.resolver_match.namespace != "dashboard_web" or not request.user.is_authenticated:
            return
        from zoneinfo import ZoneInfo

        from django.utils import timezone

        from .models import Preferences

        request.prefs = Preferences.objects.filter(user=request.user).first()
        if request.prefs:
            timezone.activate(ZoneInfo(request.prefs.zone))
        request.home = selected(request)
        request.homes = Household.objects.filter(memberships__user=request.user)
        home_id = request.home.pk if request.home else None
        expected = request.headers.get("X-HomePilot-Household")
        if expected and expected != str(home_id):
            return HttpResponse("Household changed. Reload the page.", status=409)
        if request.method == "POST":
            for key in ("home_id", "household_id"):
                if request.POST.get(key) and request.POST[key] != str(home_id):
                    return HttpResponse("Household changed. Reload before saving.", status=409)
        if request.session.get("active_household_id") != home_id:
            request.session.pop("bill_list", None)
            request.session["active_household_id"] = home_id
