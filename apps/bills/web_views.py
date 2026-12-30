import hashlib
import logging
from datetime import datetime
from decimal import Decimal
from uuid import uuid4

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_POST

from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.audit.services import AuditService
from apps.bills.models import Bill, BillCategory, BillDocument
from apps.bills.services.bill_service import BillService
from apps.bills.tasks import queue_draft
from apps.bills.validators import validate_bill_document
from apps.bills.workspace import extras
from apps.households.models import Household
from apps.payments.models import Payment, PaymentMethod
from apps.payments.services.payment_service import PaymentService

logger = logging.getLogger(__name__)


def preview_result(request, **data):
    from django.http import JsonResponse

    notices = list(messages.get_messages(request))
    return JsonResponse(dict(message=" ".join(str(m) for m in notices), **data))


def form_error(request, label, error):
    from decimal import InvalidOperation

    from django.core.exceptions import ValidationError

    from apps.audit.services import reference

    if isinstance(error, ValidationError):
        detail = " ".join(error.messages)
    elif isinstance(error, ValueError):
        detail = str(error)
    elif isinstance(error, InvalidOperation):
        detail = "Enter a valid amount."
    else:
        operation = (reference.get() or "")[:10]
        logger.exception("Unexpected bill error %s", operation)
        detail = f"Review the bill history before retrying. Reference {operation}."
    messages.error(request, f"{label}: {detail}")


@require_POST
@login_required(login_url="dashboard_web:login")
def mark_bill_paid_web(request, bill_id):
    """
    State-changing web action to record payment and mark a bill as paid.
    Enforces POST method with CSRF protection and synchronizes the payments ledger.
    """
    bill = get_object_or_404(
        Bill,
        id=bill_id,
        household=request.home,
    )

    if bill.outstanding_balance <= 0:
        return redirect("dashboard_web:bill-detail", bill_id=bill.pk)
    if bill.outstanding_balance > Decimal("0.00"):
        PaymentService.record_payment(
            bill=bill,
            user=request.user,
            amount=bill.outstanding_balance,
            payment_date=timezone.localdate(),
            payment_method=PaymentMethod.OTHER,
            notes="Marked paid via web dashboard quick action.",
        )

    AuditService.log(
        action=AuditEvent.Action.BILL_PAID,
        actor=request.user,
        household=bill.household,
        entity=bill,
        description=f"Bill '{bill.provider_name}' marked as paid via web by {request.user.display_name}.",
    )

    messages.success(request, f"Bill '{bill.provider_name}' has been marked as paid!")
    return redirect("dashboard_web:dashboard")


@login_required(login_url="dashboard_web:login")
def bill_upload_view(request, preview=False):
    """
    Two-step web flow for adding a household bill.
    Supports Option A (Upload Bill document with AI extraction and review)
    and Option B (Direct manual bill entry without document upload).
    """
    user = request.user
    households = Household.objects.filter(memberships__user=user)

    if not households.exists():
        request.session["resume_home"] = "/bills/upload/"
        messages.error(request, "Please create or join a household first.")
        return redirect("dashboard_web:household")

    active_household = request.home
    members = User.objects.filter(household_memberships__household=active_household)

    mode = request.GET.get("mode", "upload")  # "upload" or "manual"
    step = "upload"  # "upload" or "review"
    extracted_data = {}
    manual_data = {}
    doc_id = None

    # Handle direct review link via GET query param (e.g. from pending queue)
    requested_doc_id = request.GET.get("doc_id")
    if requested_doc_id and request.method == "GET":
        target_doc = BillDocument.objects.filter(
            id=requested_doc_id,
            household=active_household,
            bill__isnull=True,
        ).first()
        if target_doc:
            step = "review"
            doc_id = target_doc.id
            extracted_data = target_doc.extracted_data or {}

    if request.method == "POST":
        action = request.POST.get("action")

        if action == "upload_file":
            uploaded_files = request.FILES.getlist("bill_files") or (
                [request.FILES["bill_file"]] if "bill_file" in request.FILES else []
            )
            if not uploaded_files:
                messages.error(
                    request, "Please select at least one bill file to upload."
                )
            else:
                processed_docs = []
                for uploaded_file in uploaded_files:
                    try:
                        validate_bill_document(uploaded_file)

                        # Compute SHA-256 hash for duplicate detection
                        content = uploaded_file.read()
                        uploaded_file.seek(0)
                        file_hash = hashlib.sha256(content).hexdigest()

                        # Check for existing document with same checksum in household
                        existing_dup = BillDocument.objects.filter(
                            household=active_household,
                            file_hash=file_hash,
                        ).first()
                        is_duplicate = existing_dup is not None
                        duplicate_warning = (
                            f"Identical file content previously uploaded on "
                            f"{existing_dup.created_at.strftime('%Y-%m-%d')} ({existing_dup.file_name})."
                            if is_duplicate
                            else ""
                        )

                        # Create draft document record
                        doc = BillDocument.objects.create(
                            household=active_household,
                            uploaded_by=user,
                            file=uploaded_file,
                            file_name=uploaded_file.name,
                            file_size=uploaded_file.size,
                            file_hash=file_hash,
                            is_possible_duplicate=is_duplicate,
                            duplicate_warning=duplicate_warning,
                            mime_type=getattr(
                                uploaded_file,
                                "content_type",
                                "application/octet-stream",
                            ),
                        )

                        AuditService.log(
                            action=AuditEvent.Action.DOCUMENT_UPLOADED,
                            actor=user,
                            household=active_household,
                            entity=doc,
                            description=f"Document '{uploaded_file.name}' uploaded for analysis.",
                            metadata={
                                "file_name": uploaded_file.name,
                                "file_size": uploaded_file.size,
                                "mime_type": doc.mime_type,
                                "is_duplicate": is_duplicate,
                            },
                        )

                        queue_draft(doc)
                        processed_docs.append(doc)

                    except Exception as e:
                        form_error(
                            request, f"Upload failed for '{uploaded_file.name}'", e
                        )

                if processed_docs:
                    if any(d.extraction_status == "PENDING" for d in processed_docs):
                        messages.info(
                            request, "Saved drafts. Refresh to see extraction progress."
                        )
                        return (
                            preview_result(request)
                            if preview
                            else redirect("/bills/upload/")
                        )
                    if len(processed_docs) == 1:
                        # Single upload: take user directly to review
                        doc = processed_docs[0]
                        step = "review"
                        doc_id = doc.id
                        extracted_data = doc.extracted_data or {}
                        if (
                            doc.extraction_status
                            == BillDocument.ExtractionStatus.FAILED
                        ):
                            messages.warning(
                                request,
                                "Could not automatically extract all bill details. You can enter or correct the information manually.",
                            )
                        elif not extracted_data.get("amount") or not extracted_data.get(
                            "due_date"
                        ):
                            messages.warning(
                                request,
                                "Could not automatically extract all bill details. You can enter or correct the information manually.",
                            )
                        else:
                            messages.success(
                                request,
                                f"Document '{doc.file_name}' parsed! Please review details below.",
                            )
                    else:
                        # Multiple uploads: notify user and display review queue
                        messages.success(
                            request,
                            f"Successfully uploaded and analyzed {len(processed_docs)} documents! "
                            "Please review each document below to save your bills.",
                        )
                        step = "upload"

        elif action == "confirm_bill":
            doc_id = request.POST.get("doc_id")
            doc = get_object_or_404(BillDocument, id=doc_id, household=request.home)

            try:
                amt = request.POST.get("amount")
                due_date_str = request.POST.get("due_date")
                issue_date_str = request.POST.get("issue_date")
                provider_name = request.POST.get("provider_name", "").strip()
                category = request.POST.get("category", BillCategory.OTHER)
                currency = request.POST.get("currency", "INR")
                billing_period = request.POST.get("billing_period", "").strip()
                reference_number = request.POST.get("reference_number", "").strip()
                notes = request.POST.get("notes", "").strip()

                assigned_to_id = request.POST.get("assigned_to")
                assigned_to = None
                if assigned_to_id:
                    assigned_to = User.objects.filter(
                        id=assigned_to_id,
                        household_memberships__household=doc.household,
                    ).first()
                    if not assigned_to:
                        raise ValueError(
                            f"Selected member is not an active member of '{doc.household.name}'."
                        )

                similar = (
                    Bill.objects.filter(
                        household=request.home,
                        provider_name__iexact=provider_name,
                        due_date=due_date_str,
                    )
                    if due_date_str
                    else Bill.objects.none()
                )
                if reference_number:
                    similar = similar | Bill.objects.filter(
                        household=request.home,
                        reference_number__iexact=reference_number,
                        provider_name__iexact=provider_name,
                    )
                if similar.exists() and not request.POST.get("confirm_duplicate"):
                    raise ValueError(
                        "Possible duplicate. Review the existing bill below or confirm a separate bill."
                    )
                bill = BillService.create_bill(
                    household=doc.household,
                    uploaded_by=user,
                    provider_name=provider_name,
                    amount=amt,
                    due_date=due_date_str,
                    category=category,
                    currency=currency,
                    assigned_to=assigned_to,
                    issue_date=issue_date_str,
                    billing_period=billing_period,
                    reference_number=reference_number,
                    notes=notes,
                    document=doc,
                    source="DOCUMENT_UPLOAD",
                )

                messages.success(
                    request, f"Bill '{bill.provider_name}' saved successfully!"
                )
                return (
                    preview_result(request, saved=bill.pk)
                    if preview
                    else redirect("dashboard_web:dashboard")
                )

            except Exception as e:
                form_error(request, "Could not save bill", e)
                step = "review"
                extracted_data = request.POST.dict()

        elif action == "manual_bill":
            try:
                amt = request.POST.get("amount")
                due_date_str = request.POST.get("due_date")
                issue_date_str = request.POST.get("issue_date")
                provider_name = request.POST.get("provider_name", "").strip()
                category = request.POST.get("category", BillCategory.OTHER)
                currency = request.POST.get("currency", "INR")
                billing_period = request.POST.get("billing_period", "").strip()
                reference_number = request.POST.get("reference_number", "").strip()
                notes = request.POST.get("notes", "").strip()

                assigned_to_id = request.POST.get("assigned_to")
                assigned_to = None
                if assigned_to_id:
                    assigned_to = User.objects.filter(
                        id=assigned_to_id,
                        household_memberships__household=active_household,
                    ).first()
                    if not assigned_to:
                        raise ValueError(
                            f"Selected member is not an active member of '{active_household.name}'."
                        )

                similar = (
                    Bill.objects.filter(
                        household=request.home,
                        provider_name__iexact=provider_name,
                        due_date=due_date_str,
                    )
                    if due_date_str
                    else Bill.objects.none()
                )
                if reference_number:
                    similar = similar | Bill.objects.filter(
                        household=request.home,
                        reference_number__iexact=reference_number,
                        provider_name__iexact=provider_name,
                    )
                if similar.exists() and not request.POST.get("confirm_duplicate"):
                    raise ValueError(
                        "Possible duplicate. Review the existing bill below or confirm a separate bill."
                    )
                bill = BillService.create_bill(
                    household=active_household,
                    uploaded_by=user,
                    provider_name=provider_name,
                    amount=amt,
                    due_date=due_date_str,
                    category=category,
                    currency=currency,
                    assigned_to=assigned_to,
                    issue_date=issue_date_str,
                    billing_period=billing_period,
                    reference_number=reference_number,
                    notes=notes,
                    document=None,
                    source="MANUAL",
                )

                messages.success(
                    request, f"Bill '{bill.provider_name}' created successfully!"
                )
                return (
                    preview_result(request, saved=bill.pk)
                    if preview
                    else redirect("dashboard_web:dashboard")
                )

            except Exception as e:
                form_error(request, "Could not create bill", e)
                mode = "manual"
                manual_data = request.POST.dict()

    if preview:
        return preview_result(request, draft=doc_id)

    unreviewed_docs = BillDocument.objects.filter(
        household=active_household,
        bill__isnull=True,
    ).order_by("-created_at")

    current_doc = None
    if doc_id:
        current_doc = BillDocument.objects.filter(
            id=doc_id, household=request.home
        ).first()

    provider = (extracted_data or manual_data).get("provider_name")
    matches = (
        Bill.objects.filter(
            household=request.home, provider_name__iexact=provider
        ).order_by("-due_date")[:5]
        if provider
        else []
    )
    from django.conf import settings
    from apps.documents.services.ocr import get_document_parser

    ocr_service = get_document_parser().ocr_service
    ocr_available = (
        ocr_service.is_available() if hasattr(ocr_service, "is_available") else False
    )
    extraction_backend = getattr(settings, "BILL_EXTRACTION_BACKEND", "mock").lower()

    context = {
        "matches": matches,
        "possible_duplicate": bool(request.method == "POST" and provider and matches),
        "step": step,
        "mode": mode,
        "doc_id": doc_id,
        "current_doc": current_doc,
        "unreviewed_docs": unreviewed_docs,
        "extracted_data": extracted_data,
        "manual_data": manual_data,
        "household": active_household,
        "members": members,
        "categories": BillCategory.choices,
        "ocr_available": ocr_available,
        "extraction_backend": extraction_backend,
    }
    return render(request, "bills/upload.html", context)


@login_required(login_url="dashboard_web:login")
@require_POST
def delete_bill_document_web(request, doc_id):
    """
    Deletes an unconfirmed/draft BillDocument.
    Only permitted if document is not linked to a finalized bill,
    and user is either original uploader or household owner.
    """
    user = request.user
    doc = get_object_or_404(
        BillDocument.objects.select_related("household", "uploaded_by"),
        id=doc_id,
        household=request.home,
    )

    if doc.bill is not None:
        messages.error(
            request, "Cannot delete document: it is already linked to a confirmed bill."
        )
        return redirect("dashboard_web:bill-upload")

    is_uploader = doc.uploaded_by == user
    is_owner = doc.household.is_owner(user)
    if not (is_uploader or is_owner):
        messages.error(
            request, "You do not have permission to delete this draft document."
        )
        return redirect("dashboard_web:bill-upload")

    file_name = doc.file_name
    household = doc.household

    if doc.file:
        try:
            doc.file.delete(save=False)
        except Exception as e:
            logger.warning("Failed to delete physical file for doc #%s: %s", doc.id, e)

    doc.delete()

    AuditService.log(
        action=AuditEvent.Action.DOCUMENT_DELETED,
        actor=user,
        household=household,
        entity=None,
        description=f"Draft document '{file_name}' deleted by {user.display_name}.",
        metadata={"file_name": file_name, "document_id": doc_id},
    )

    messages.success(request, f"Draft document '{file_name}' was deleted.")
    return redirect("dashboard_web:bill-upload")


@login_required(login_url="dashboard_web:login")
@require_POST
def retry_document_extraction_web(request, doc_id):
    """
    Retries AI extraction on an unconfirmed draft BillDocument.
    Re-runs OCR and structured extraction service, updating status and extracted data.
    """
    user = request.user
    doc = get_object_or_404(
        BillDocument.objects.select_related("household"),
        id=doc_id,
        household=request.home,
    )

    if doc.bill is not None:
        messages.error(request, "Document is already linked to a confirmed bill.")
        return redirect("dashboard_web:bill-upload")

    doc.extraction_status = "PENDING"
    doc.save(update_fields=["extraction_status"])
    queue_draft(doc)
    if doc.extraction_status == "PENDING":
        messages.info(request, "Retry queued.")
        return redirect("/bills/upload/")
    return redirect(f"{reverse('dashboard_web:bill-upload')}?doc_id={doc.id}")


@login_required(login_url="dashboard_web:login")
def bill_edit_view(request, bill_id):
    """
    Web view for reviewing and modifying an existing bill.
    Preserves audit trail, updates reminder schedules, and maintains multi-tenant isolation.
    """
    user = request.user
    bill = get_object_or_404(
        Bill.objects.select_related(
            "household", "assigned_to", "uploaded_by"
        ).prefetch_related("documents"),
        id=bill_id,
        household=request.home,
    )
    members = User.objects.filter(household_memberships__household=bill.household)

    if request.method == "POST":
        try:
            assigned_to_id = request.POST.get("assigned_to")
            assigned_to = None
            if assigned_to_id:
                assigned_to = User.objects.filter(
                    id=assigned_to_id, household_memberships__household=bill.household
                ).first()
                if not assigned_to:
                    raise ValueError(
                        f"Selected member is not an active member of '{bill.household.name}'."
                    )

            amt = request.POST.get("amount")
            due_date = request.POST.get("due_date")
            issue_date = request.POST.get("issue_date")
            provider_name = request.POST.get("provider_name", "").strip()
            category = request.POST.get("category", BillCategory.OTHER)
            currency = request.POST.get("currency", "INR")
            billing_period = request.POST.get("billing_period", "").strip()
            reference_number = request.POST.get("reference_number", "").strip()
            notes = request.POST.get("notes", "").strip()

            BillService.update_bill(
                bill=bill,
                user=user,
                provider_name=provider_name,
                category=category,
                amount=amt,
                currency=currency,
                due_date=due_date,
                issue_date=issue_date,
                billing_period=billing_period,
                reference_number=reference_number,
                assigned_to=assigned_to,
                notes=notes,
            )
            messages.success(
                request, f"Bill '{bill.provider_name}' updated successfully."
            )
            return redirect(
                request.session.get("bill_list", "/bills/") + f"#bill-{bill.pk}"
            )
        except Exception as e:
            form_error(request, "Could not update bill", e)

    context = {
        "bill": bill,
        "members": members,
        "categories": BillCategory.choices,
    }
    return render(request, "bills/edit.html", context)


@login_required(login_url="dashboard_web:login")
def bill_detail_view(request, bill_id, preview=False):
    """
    Detailed bill ledger view displaying:
    - Bill metadata and outstanding balance progress.
    - Attached bill document preview/link.
    - Full payment history with receipts and adjustment ledger.
    - Payment recording form (full or partial).
    - Owner adjustment/reversal action.
    """
    user = request.user
    bill = get_object_or_404(
        Bill.objects.select_related(
            "household", "assigned_to", "uploaded_by"
        ).prefetch_related(
            "payments__paid_by",
            "payments__receipt",
            "payments__adjustments__adjusted_by",
            "documents",
        ),
        id=bill_id,
        household=request.home,
    )

    if preview and request.method == "GET":
        from apps.dashboard.preview import detail

        return detail(bill, user)

    is_owner = bill.household.is_owner(user)

    if request.method == "POST":
        action = request.POST.get("action")

        if action == "record_payment":
            try:
                amt_str = request.POST.get("amount")
                pay_method = request.POST.get("payment_method", PaymentMethod.UPI)
                tx_ref = request.POST.get("transaction_reference", "").strip()
                notes = request.POST.get("notes", "").strip()
                payment_date_str = request.POST.get("payment_date")
                receipt_file = request.FILES.get("receipt_file")

                payment_date = None
                if payment_date_str:
                    payment_date = datetime.strptime(
                        payment_date_str, "%Y-%m-%d"
                    ).date()

                payment = PaymentService.record_payment(
                    bill=bill,
                    user=user,
                    amount=Decimal(amt_str),
                    request_key=request.POST.get("request_key"),
                    payment_date=payment_date,
                    payment_method=pay_method,
                    transaction_reference=tx_ref,
                    notes=notes,
                )

                if receipt_file:
                    try:
                        PaymentService.attach_receipt(payment, user, receipt_file)
                    except Exception:
                        logger.exception(
                            "Receipt upload failed for payment %s", payment.pk
                        )
                        messages.warning(
                            request,
                            f"Payment #{payment.pk} saved. Retry only the receipt below.",
                        )
                        return (
                            preview_result(request, saved=True)
                            if preview
                            else redirect("dashboard_web:bill-detail", bill_id=bill.pk)
                        )

                bill.refresh_from_db()
                messages.success(
                    request,
                    f"Payment of ₹{payment.amount} recorded successfully! Remaining balance: ₹{bill.outstanding_balance}.",
                )
                return (
                    preview_result(request, saved=True)
                    if preview
                    else redirect("dashboard_web:bill-detail", bill_id=bill.id)
                )

            except Exception as e:
                form_error(request, "Could not record payment", e)
                if preview:
                    return preview_result(request, saved=False)

        elif action == "adjust_payment":
            if not is_owner:
                messages.error(
                    request, "Only household owners are authorized to adjust payments."
                )
            else:
                try:
                    payment_id = request.POST.get("payment_id")
                    payment = get_object_or_404(Payment, id=payment_id, bill=bill)
                    adj_amount = Decimal(request.POST.get("amount", "0"))
                    reason = request.POST.get("reason", "").strip()

                    PaymentService.record_adjustment(
                        payment=payment,
                        adjusted_by=user,
                        amount=adj_amount,
                        reason=reason,
                    )
                    bill.refresh_from_db()
                    messages.success(
                        request,
                        f"Adjustment of ₹{adj_amount} recorded for Payment #{payment.id}. Bill balance updated to ₹{bill.outstanding_balance}.",
                    )
                    return redirect("dashboard_web:bill-detail", bill_id=bill.id)

                except Exception as e:
                    form_error(request, "Could not adjust payment", e)

        elif action == "void_payment":
            if not is_owner:
                messages.error(
                    request, "Only household owners are authorized to void payments."
                )
            else:
                try:
                    payment_id = request.POST.get("payment_id")
                    payment = get_object_or_404(Payment, id=payment_id, bill=bill)
                    reason = request.POST.get("reason", "Voided via dashboard").strip()

                    PaymentService.void_payment(payment, user, reason=reason)
                    bill.refresh_from_db()
                    messages.success(
                        request,
                        f"Payment #{payment.id} voided successfully. Bill balance restored to ₹{bill.outstanding_balance}.",
                    )
                    return redirect("dashboard_web:bill-detail", bill_id=bill.id)

                except Exception as e:
                    form_error(request, "Could not void payment", e)

    pct_paid = 0
    if bill.amount > Decimal("0.00"):
        pct_paid = min(100, int((bill.total_paid / bill.amount) * 100))

    payments_list = bill.payments.all().order_by("-payment_date", "-created_at")

    context = {
        "bill": bill,
        "is_owner": is_owner,
        "pct_paid": pct_paid,
        "request_key": uuid4(),
        **extras(bill, user),
        "payments": payments_list,
        "payment_methods": PaymentMethod.choices,
        "today": timezone.localdate(),
    }
    return render(request, "bills/detail.html", context)


@login_required(login_url="dashboard_web:login")
def download_payment_receipt_view(request, payment_id):
    """Securely downloads an uploaded payment receipt after verifying household isolation."""
    payment = get_object_or_404(
        Payment.objects.select_related("household"),
        id=payment_id,
        household=request.home,
    )
    if not hasattr(payment, "receipt") or not payment.receipt.file:
        raise Http404("Receipt file does not exist for this payment.")

    return FileResponse(
        payment.receipt.file.open("rb"),
        content_type=payment.receipt.mime_type or "application/octet-stream",
        as_attachment=True,
        filename=payment.receipt.file_name,
    )
