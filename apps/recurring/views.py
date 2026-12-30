from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import RecurringSchedule
from .serializers import RecurringOccurrenceSerializer, RecurringScheduleSerializer
from .services.schedule_service import (
    RecurringScheduleService,
)


class RecurringScheduleViewSet(viewsets.ModelViewSet):
    """
    CRUD API for household recurring bill schedules.
    Enforces multi-tenant isolation and provides pause/resume/trigger actions.
    """

    permission_classes = [IsAuthenticated]
    serializer_class = RecurringScheduleSerializer

    def get_queryset(self):
        queryset = (
            RecurringSchedule.objects.filter(household__memberships__user=self.request.user)
            .select_related("household", "created_by", "assigned_to")
            .prefetch_related("occurrences__bill")
            .distinct()
        )

        household_id = self.request.query_params.get("household")
        if household_id:
            queryset = queryset.filter(household_id=household_id)

        is_active = self.request.query_params.get("is_active")
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() in ("true", "1"))

        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def pause(self, request, pk=None):
        """Pauses a recurring schedule to halt automatic bill generation."""
        schedule = self.get_object()
        schedule.is_active = False
        schedule.save(update_fields=["is_active", "updated_at"])
        return Response(
            {"message": f"Recurring schedule for '{schedule.provider_name}' paused.", "is_active": False},
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"])
    def resume(self, request, pk=None):
        """Resumes a paused recurring schedule."""
        schedule = self.get_object()
        schedule.is_active = True
        schedule.save(update_fields=["is_active", "updated_at"])
        return Response(
            {"message": f"Recurring schedule for '{schedule.provider_name}' resumed.", "is_active": True},
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"])
    def trigger(self, request, pk=None):
        """On-demand execution: generates the next bill occurrence immediately."""
        schedule = self.get_object()
        if schedule.variable and request.data.get("confirm_estimate") != "yes":
            return Response({"error": "Confirm the invoice amount first."}, status=400)
        from django.core.exceptions import ValidationError

        from apps.recurring.services.schedule_service import RecurringScheduleService

        try:
            schedule, bill = RecurringScheduleService.trigger_occurrence(schedule, request.user)
        except ValidationError as exc:
            return Response({"error": " ".join(exc.messages)}, status=400)
        occurrence = bill.recurring_occurrence
        return Response(
            {
                "message": f"Generated bill occurrence for {schedule.provider_name}.",
                "occurrence": RecurringOccurrenceSerializer(occurrence).data,
                "next_due_date": schedule.next_due_date.isoformat(),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["get"])
    def occurrences(self, request, pk=None):
        """Lists all historical bill occurrences generated for this schedule."""
        schedule = self.get_object()
        occurrences = schedule.occurrences.select_related("bill").all()
        serializer = RecurringOccurrenceSerializer(occurrences, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"])
    def missed(self, request):
        """Lists active recurring schedules that have missed past due dates."""
        missed = RecurringScheduleService.detect_missed_schedules(household=None)
        user_missed = [
            {
                "schedule_id": m["schedule"].id,
                "provider_name": m["schedule"].provider_name,
                "missed_period": m["missed_period"],
                "missed_due_date": m["missed_due_date"].isoformat(),
                "days_overdue": m["days_overdue"],
            }
            for m in missed
            if m["schedule"].household.is_member(request.user)
        ]
        return Response(user_missed, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def catch_up(self, request, pk=None):
        """Generates missed bill occurrences for overdue cycles."""
        schedule = self.get_object()
        bills = RecurringScheduleService.catch_up_missed_occurrences(schedule, request.user)
        return Response(
            {
                "message": f"Generated {len(bills)} catch-up bills for {schedule.provider_name}.",
                "generated_count": len(bills),
                "next_due_date": schedule.next_due_date.isoformat(),
            },
            status=status.HTTP_200_OK,
        )
