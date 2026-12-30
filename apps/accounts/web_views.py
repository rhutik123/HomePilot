from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import redirect, render

from apps.accounts.models import User
from apps.audit.services import AuditService


def web_login_view(request):
    """Web login view with brute-force rate-limiting."""
    if request.user.is_authenticated:
        return redirect("dashboard_web:dashboard")

    if request.method == "POST":
        client_ip = (
            request.META.get("HTTP_X_FORWARDED_FOR", request.META.get("REMOTE_ADDR", "127.0.0.1"))
            .split(",")[0]
            .strip()
        )
        cache_key = f"web_login_attempts_{client_ip}"
        failed_attempts = cache.get(cache_key, 0)
        if failed_attempts >= 5:
            messages.error(
                request, "Too many failed login attempts. Please wait 1 minute before trying again."
            )
            return render(request, "accounts/login.html")

        ident = request.POST.get("username_or_email", "").strip()
        pwd = request.POST.get("password", "")

        username = ident
        if "@" in ident:
            user_obj = User.objects.filter(email__iexact=ident).first()
            if user_obj:
                username = user_obj.username

        user = authenticate(username=username, password=pwd)
        if user:
            cache.delete(cache_key)
            login(request, user)
            if request.GET.get("next", "").startswith("/preview/"):
                return redirect("/preview/")
            return redirect("dashboard_web:dashboard")

        cache.set(cache_key, failed_attempts + 1, timeout=60)
        messages.error(request, "Invalid username/email or password.")

    return render(request, "accounts/login.html")


def web_logout_view(request):
    """Web logout view. Enforces POST request for safe state change."""
    if request.method == "POST":
        logout(request)
        messages.info(request, "You have been logged out.")
        return redirect("dashboard_web:login")
    messages.warning(request, "Logout must be performed via POST.")
    return redirect("dashboard_web:dashboard")


def web_register_view(request):
    """Web registration view with strict password validation and rate-limiting."""
    if request.user.is_authenticated:
        return redirect("dashboard_web:dashboard")

    if request.method == "POST":
        client_ip = (
            request.META.get("HTTP_X_FORWARDED_FOR", request.META.get("REMOTE_ADDR", "127.0.0.1"))
            .split(",")[0]
            .strip()
        )
        reg_cache_key = f"web_register_attempts_{client_ip}"
        reg_attempts = cache.get(reg_cache_key, 0)
        if reg_attempts >= 10:
            messages.error(
                request, "Too many registration attempts. Please wait 1 minute before trying again."
            )
            return render(request, "accounts/register.html")

        username = request.POST.get("username", "").strip()
        email = request.POST.get("email", "").strip()
        pwd = request.POST.get("password", "")
        pwd_confirm = request.POST.get("password_confirm", "")

        if not username or not email or not pwd:
            messages.error(request, "All fields are required.")
        elif pwd != pwd_confirm:
            messages.error(request, "Passwords do not match.")
        elif User.objects.filter(username=username).exists():
            messages.error(request, "Username is already taken.")
        elif User.objects.filter(email=email).exists():
            messages.error(request, "Email is already registered.")
        else:
            dummy_user = User(username=username, email=email)
            try:
                validate_password(pwd, user=dummy_user)
            except DjangoValidationError as err:
                for msg in err.messages:
                    messages.error(request, msg)
                return render(request, "accounts/register.html")

            try:
                user = User.objects.create_user(username=username, email=email, password=pwd)
                cache.set(reg_cache_key, reg_attempts + 1, timeout=60)
                AuditService.log(
                    action="USER_REGISTERED",
                    actor=user,
                    description=f"New user '{user.username}' registered via web form.",
                    ip_address=client_ip,
                )
                login(request, user)
                messages.success(request, "Registration successful! Welcome to HomePilot.")
                return redirect("dashboard_web:dashboard")
            except Exception as e:
                messages.error(request, f"Error creating account: {e}")

    return render(request, "accounts/register.html")
