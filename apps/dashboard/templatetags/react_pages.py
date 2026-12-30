"""Expose explicit page properties to React, using the authorized web view's context."""

from django import template
from django.contrib.staticfiles import finders

from apps.dashboard.preview import bootstrap

register = template.Library()


def fields(obj, names):
    return {key: getattr(obj, key) for key in names.split()} if obj else {}


def pager(page):
    return dict(
        page=page.number, pages=page.paginator.num_pages, count=page.paginator.count
    )


def schedule(s):
    return fields(
        s,
        "id provider_name category expected_amount next_due_date end_date variable "
        "frequency interval_count day_of_month is_active assigned_to_id notes",
    )


def planner(c):
    def entry(item):
        if hasattr(item, "expected_amount"):
            return dict(
                id=item.pk,
                name=item.provider_name,
                estimate=True,
                amount=item.expected_amount,
            )
        return dict(
            id=item.pk,
            name=item.provider_name,
            paid=item.status == "PAID",
            amount=item.outstanding_balance,
        )

    return dict(
        **{
            k: c[k]
            for k in (
                "first",
                "prev",
                "end",
                "payday",
                "confirmed",
                "estimated",
                "owner",
            )
        },
        due=[dict(**entry(b), date=b.due_date) for b in c["due"]],
        estimates=[dict(**entry(s), date=d) for d, s in c["estimates"]],
        days=[
            dict(day=d, items=[entry(x) for x in items])
            for week in c["weeks"]
            for d, items in week
        ],
        budgets=[
            dict(
                label=label,
                total=total,
                limit=limit,
                over=bool(over),
                diff=diff,
                bills=[fields(b, "id provider_name amount") for b in bills],
            )
            for label, bills, total, limit, over, diff in c["budgets"]
        ],
    )


def preferences(c, request):
    return dict(
        owner=c["owner"],
        profile=fields(request.user, "first_name last_name email"),
        prefs=fields(request.prefs, "payday zone"),
        zones=c["zones"],
        services=c["services"],
        heartbeat=getattr(c["heartbeat"], "last_seen", None),
        deliveries=list(c["deliveries"]),
        others=[dict(id=m.pk, name=m.user.display_name) for m in c["others"]],
        invitations=[
            dict(
                id=i.pk,
                name=i.household.name,
                by=i.invited_by.display_name,
                role=i.get_role_display(),
                expires=i.expires,
            )
            for i in c["invitations"]
        ],
        outgoing=[fields(i, "id email role state expires") for i in c["outgoing"]],
    )


def search(c):
    matches = list(c["routes"])
    for b in c.get("results", []):
        matches.append(
            (
                f"Bill · {b.provider_name} · {b.due_date} · ₹{b.amount}",
                f"/bills/{b.pk}/",
            )
        )
    for d in c.get("docs", []):
        matches.append(
            (
                d.file_name,
                f"/bills/{d.bill_id}/" if d.bill_id else f"/bills/upload/?draft={d.pk}",
            )
        )
    for p in c.get("payments", []):
        matches.append(
            (
                f"Payment · {p.bill.provider_name} · ₹{p.net_amount}",
                f"/bills/{p.bill_id}/",
            )
        )
    matches.extend(
        (f"Schedule · {s.provider_name}", f"/recurring/{s.pk}/")
        for s in c.get("schedules", [])
    )
    matches.extend(
        (f"Member · {m.user.display_name}", "/household/") for m in c.get("members", [])
    )
    return dict(
        matches=matches,
        combined=c.get("combined"),
        homes=[fields(h, "id name balance") for h in c.get("all_homes", [])],
    )


def page_data(c, request, name):
    if name == "plan":
        return planner(c)
    if name == "workspace":
        return preferences(c, request)
    if name == "search":
        return search(c)
    if name == "library":
        return dict(
            **pager(c["page"]),
            bills=[
                dict(
                    **fields(b, "id provider_name amount"),
                    docs=[fields(d, "id file_name") for d in b.documents.all()],
                    payments=[
                        dict(
                            **fields(p, "id payment_date net_amount"),
                            receipt=hasattr(p, "receipt"),
                            by=p.paid_by.display_name if p.paid_by else "Former member",
                        )
                        for p in b.payments.all()
                    ],
                )
                for b in c["page"]
            ],
        )
    if name == "household":
        return dict(
            owner=c["is_owner"],
            people=[
                dict(
                    **fields(m, "id role user_id joined_at"),
                    name=m.user.display_name,
                    email=m.user.email,
                    founder=m.user_id == request.home.created_by_id,
                )
                for m in c["members"]
            ],
        )
    if name == "audit-log":
        return dict(
            **pager(c["events"]),
            actions=c["actions"],
            types=c["entity_types"],
            events=[
                dict(
                    **fields(e, "id description created_at entity_type entity_id"),
                    action=e.get_action_display(),
                    actor=e.actor.display_name if e.actor else "System",
                    operation=str((e.metadata or {}).get("operation_id", ""))[:10],
                    changes=(e.metadata or {}).get("changes"),
                )
                for e in c["events"]
            ],
        )
    if name == "spending-insights":
        return dict(
            summary=c["summary"],
            explanation=c["ai_narrative"],
            alerts=[
                fields(i, "id title description severity created_at amount_difference")
                for i in c["active_insights"]
            ],
        )
    if name == "reports":
        return {
            k: c[k]
            for k in (
                "preset",
                "date_from",
                "date_to",
                "overview",
                "categories",
                "providers",
                "trends",
                "recurring",
                "obligations",
                "payments_data",
            )
        }
    if name == "notifications-inbox":
        return dict(
            **pager(c["notifications"]),
            unread=c["unread_count"],
            items=[
                fields(n, "id title message created_at bill_id is_read")
                for n in c["notifications"]
            ],
        )
    if name == "notification-preferences":
        return fields(
            c["preferences"],
            "email_enabled in_app_enabled whatsapp_enabled whatsapp_phone_number "
            "remind_7_days_before remind_3_days_before remind_1_day_before remind_on_due_date",
        )
    if name == "notification-deliveries":
        return dict(
            items=[
                dict(
                    **fields(
                        d,
                        "id bill_id channel status recipient_address subject "
                        "provider_response_id error_message attempt_number created_at",
                    ),
                    provider=d.bill.provider_name,
                )
                for d in c["deliveries"]
            ]
        )
    if name == "recurring-list":
        return dict(
            items=[schedule(s) for s in c["schedules"]],
            active=c["active_count"],
            paused=c["paused_count"],
            monthly=c["monthly_estimate"],
            missed=[
                dict(
                    id=x["schedule"].pk,
                    name=x["schedule"].provider_name,
                    period=x["missed_period"],
                )
                for x in c["missed_schedules"]
            ],
        )
    if name.startswith("recurring-"):
        return dict(
            item=schedule(c["schedule"]),
            frequencies=c.get("frequencies", []),
            occurrences=[
                dict(
                    **fields(o, "id bill_id period_identifier generated_at"),
                    amount=o.bill.amount,
                )
                for o in c.get("occurrences", [])
            ],
        )
    if name == "bill-edit":
        return dict(
            item=fields(
                c["bill"],
                "id provider_name category amount due_date issue_date "
                "reference_number assigned_to_id notes billing_period currency",
            )
        )
    if name.startswith("reset"):
        form = c.get("form")
        return dict(
            valid=c.get("validlink"), errors=list(form.errors.values()) if form else []
        )
    return {}


@register.simple_tag(takes_context=True)
def react_page(context):
    if not finders.find("preview/app.js"):
        return None
    request = context["request"]
    name = request.resolver_match.url_name
    return dict(
        **bootstrap(request),
        categories=context.get("categories", [])
        if name in ("plan", "recurring-create", "recurring-edit", "bill-edit")
        else [],
        screen=name,
        data=page_data(context, request, name),
        notices=[str(m) for m in context.get("messages", [])],
    )
