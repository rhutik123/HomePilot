from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.bills.serializers import BillSerializer


class DashboardSummaryAPIView(APIView):
    """
    Returns aggregated metrics and bill slices for the logged-in user's households:
    - Total pending bills and amount
    - Overdue bills and amount
    - Paid bills and amount
    - Bills assigned to the current user
    - Quick lists (upcoming, overdue, recently paid, assigned to me)
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.bills.ledger import dashboard
        from apps.households.context import selected

        data = dashboard(selected(request), request.user)
        return Response(
            {
                "metrics": data["metrics"],
                **{
                    key: BillSerializer(data[key], many=True).data
                    for key in ("upcoming_bills", "overdue_bills", "recently_paid", "assigned_to_me")
                },
            }
        )
