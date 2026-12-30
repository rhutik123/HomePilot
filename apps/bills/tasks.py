import logging

from celery import shared_task
from django.conf import settings

from apps.audit.models import AuditEvent
from apps.audit.services import AuditService, audit_operation, reference

from .models import BillDocument
from .services.document_parser import DocumentParserService
from .services.extraction import get_extraction_provider

logger = logging.getLogger(__name__)


@shared_task
def extract_draft(pk, operation_id=None):
    with audit_operation(operation_id):
        return process_draft(pk)


def process_draft(pk):
    doc = BillDocument.objects.filter(pk=pk, bill=None, extraction_status="PENDING").first()
    if not doc:
        return
    try:
        raw = DocumentParserService.extract_text(doc.file, doc.mime_type)
        provider = get_extraction_provider()
        result = provider.extract(raw, doc.mime_type)
        data = result.model_dump(mode="json")
        status = "SUCCESS" if result.amount and result.provider_name and result.due_date else "NEEDS_REVIEW"
        if not raw.strip():
            from apps.documents.services.ocr import get_document_parser

            ocr_service = get_document_parser().ocr_service
            ocr_ready = ocr_service.is_available() if hasattr(ocr_service, "is_available") else False
            data["confidence_notes"] = (
                "No readable text. Check the scan."
                if ocr_ready
                else "No text detected. Local OCR is unavailable. Enter details manually."
            )
        action = AuditEvent.Action.EXTRACTION_COMPLETED
    except Exception:
        logger.exception("Extraction failed for draft %s", pk)
        raw = ""
        status = "FAILED"
        data = {"error": "Extraction failed. Retry or enter details manually."}
        action = AuditEvent.Action.EXTRACTION_FAILED
    if BillDocument.objects.filter(pk=pk, bill=None, extraction_status="PENDING").update(
        raw_text=raw, extraction_status=status, extracted_data=data
    ):
        AuditService.log(
            action=action,
            actor=doc.uploaded_by,
            household=doc.household,
            entity=doc,
            description=f"Draft #{pk} · {status}",
            metadata={"bill_document_id": pk},
        )


def queue_draft(doc):
    if settings.CELERY_TASK_ALWAYS_EAGER:
        extract_draft(doc.pk, reference.get())
    else:
        try:
            extract_draft.apply_async(args=[doc.pk, reference.get()], retry=False)
        except Exception:
            logger.exception("Could not queue draft %s", doc.pk)
            BillDocument.objects.filter(pk=doc.pk, extraction_status="PENDING").update(
                extraction_status="FAILED",
                extracted_data={"error": "Worker unavailable. Retry or enter manually."},
            )
    doc.refresh_from_db()
