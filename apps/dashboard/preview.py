"""React workspace shell and household ledger endpoints."""

from django.contrib.auth.decorators import login_required
from django.db.models import Sum
from django.db.models.functions import TruncMonth
from django.http import JsonResponse, Http404
from django.middleware.csrf import get_token
from django.shortcuts import render, redirect
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

from apps.bills.ledger import dashboard
from apps.bills.models import Bill, BillCategory, BillDocument
from apps.bills.services.extraction import uses_gemini_extraction
from apps.bills.workspace import next_payday
from apps.payments.models import PaymentMethod


def bill_row(bill):
    return dict(
        id=bill.pk,
        name=bill.provider_name,
        category=bill.get_category_display(),
        due=bill.due_date,
        assigned=bill.assigned_to.display_name if bill.assigned_to else "Unassigned",
        amount=bill.amount,
        balance=bill.outstanding_balance,
        paid=bill.total_paid,
        status=bill.status,
        currency=bill.currency,
    )


def rows(bills):
    return [bill_row(b) for b in bills]


def detail(bill, user):
    from apps.bills.workspace import extras

    extra = extras(bill, user)
    tools = dict(
        owner=bill.household.is_owner(user),
        shares=[
            dict(
                name=u.display_name if u else "Former member",
                share=share,
                net=net,
                credit=credit,
            )
            for u, share, net, credit in extra["shares"]
        ],
        transfers=[
            dict(
                sender=r.sender.display_name,
                recipient=r.recipient.display_name,
                amount=r.amount,
            )
            for r in bill.reimbursements.select_related("sender", "recipient")
        ],
        drafts=list(extra["drafts"].values("id", "file_name")),
        schedules=[]
        if hasattr(bill, "recurring_occurrence")
        else list(
            extra["schedules"].values(
                "id", "provider_name", "next_due_date", "expected_amount"
            )
        ),
        reminders=list(extra["reminders"].values("id", "remind_at")),
        events=[
            dict(
                description=e.description,
                date=e.created_at,
                changes=(e.metadata or {}).get("changes"),
                actor=e.actor.display_name if e.actor else "System",
                operation=str((e.metadata or {}).get("operation_id", ""))[:10],
            )
            for e in extra["events"]
        ],
    )
    return JsonResponse(
        dict(
            **bill_row(bill),
            tools=tools,
            reference=bill.reference_number,
            notes=bill.notes,
            documents=list(bill.documents.values("id", "file_name")),
            payments=[
                dict(
                    id=p.pk,
                    amount=p.net_amount,
                    method=p.get_payment_method_display(),
                    date=p.payment_date,
                    receipt=hasattr(p, "receipt"),
                    void=p.status == "VOIDED",
                    original=p.amount,
                    reference=p.transaction_reference,
                    notes=p.notes,
                    adjustments=[
                        dict(amount=a.amount, reason=a.reason)
                        for a in p.adjustments.all()
                    ],
                    status=p.get_status_display(),
                    by=p.paid_by.display_name if p.paid_by else "Former member",
                )
                for p in bill.payments.all()
            ],
        )
    )


@never_cache
@login_required(login_url="/login/")
@require_GET
def workspace(request, path=""):
    if not request.home:
        return redirect("/settings/")
    home = request.home
    if path == "data/overview":
        today = timezone.localdate()
        payday = next_payday(today, getattr(request.prefs, "payday", 1))
        data = dashboard(home, request.user)
        bills = Bill.objects.filter(household=home, currency="INR")
        due = bills.exclude(status="PAID").filter(
            outstanding_balance__gt=0, due_date__lt=payday
        )
        history = (
            bills.filter(due_date__lte=today)
            .annotate(month=TruncMonth("due_date"))
            .values("month")
            .annotate(total=Sum("amount"))
            .order_by("-month")[:6]
        )
        return JsonResponse(
            dict(
                metrics=data["metrics"],
                overdue=rows(data["overdue_bills"]),
                upcoming=rows(data["upcoming_bills"]),
                payday=payday,
                before=due.aggregate(total=Sum("outstanding_balance"))["total"] or "0",
                history=list(reversed(list(history))),
            )
        )
    if path == "data/drafts":
        owner = home.is_owner(request.user)
        drafts = BillDocument.objects.filter(
            household=home, bill__isnull=True
        ).order_by("-created_at")
        fields = (
            "provider_name",
            "category",
            "amount",
            "due_date",
            "issue_date",
            "billing_period",
            "reference_number",
            "currency",
            "notes",
        )
        return JsonResponse(
            {
                "categories": BillCategory.choices,
                "aiExtraction": uses_gemini_extraction(),
                "drafts": [
                    dict(
                        id=d.pk,
                        name=d.file_name,
                        status=d.extraction_status,
                        canManage=d.uploaded_by_id == request.user.pk or owner,
                        warning=d.duplicate_warning,
                        values={
                            key: (d.extracted_data or {}).get(key) for key in fields
                        },
                    )
                    for d in drafts
                ],
            }
        )
    if path.startswith("data/"):
        raise Http404
    return render(request, "preview.html", {"workspace": bootstrap(request)})


def bootstrap(request):
    home = getattr(request, "home", None)
    user = request.user
    return dict(
        home=home.pk if home else None,
        homes=list(request.homes.values("id", "name")) if home else [],
        user=user.display_name if user.is_authenticated else "",
        uid=user.pk,
        csrf=get_token(request),
        today=timezone.localdate(),
        members=[
            dict(id=m.user_id, name=m.user.display_name)
            for m in home.memberships.select_related("user")
        ]
        if home
        else [],
        methods=PaymentMethod.choices,
    )
