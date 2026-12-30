from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch
from uuid import uuid4

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.analytics.services.analytics_service import AnalyticsService
from apps.bills.models import Bill, BillShare, Reimbursement
from apps.bills.services.bill_service import BillService
from apps.households.models import Budget, Household, HouseholdMembership
from apps.payments.services.payment_service import PaymentService
from apps.recurring.models import RecurringSchedule
from apps.recurring.services.schedule_service import RecurringScheduleService
from apps.reminders.models import InAppNotification
from apps.reminders.services.dispatcher import NotificationDispatcherService


class HouseholdFlows(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user(username="owner", email="owner@example.com")
        cls.other = User.objects.create_user(username="guest", email="guest@example.com")
        cls.home = Household.objects.create(name="Home", created_by=cls.user)
        HouseholdMembership.objects.create(user=cls.user, household=cls.home, role="OWNER")
        HouseholdMembership.objects.create(user=cls.other, household=cls.home)
        cls.today = timezone.localdate()
        cls.bill = BillService.create_bill(
            cls.home, cls.user, "Electricity", "3150", cls.today + timedelta(days=5)
        )
        cls.payment = PaymentService.record_payment(cls.bill, cls.user, Decimal("1500"))
        cls.bill.refresh_from_db()

    def setUp(self):
        self.client.force_login(self.user)
        self.url = f"/bills/{self.bill.pk}/"

    def test_dashboard_agrees_with_api_and_partial_overdue(self):
        self.assertEqual(self.client.get("/dashboard/").context["metrics"]["pending_total"], "1650.00")
        for url in ("/api/dashboard/summary/", "/api/v1/dashboard/summary/"):
            self.assertEqual(self.client.get(url).json()["metrics"]["pending_total"], "1650.00")
        BillService.update_bill(self.bill, self.user, due_date=self.today - timedelta(days=1))
        self.assertEqual(self.client.get("/dashboard/").context["metrics"]["overdue_total"], "1650.00")
        self.assertContains(self.client.get("/bills/?status=OVERDUE"), "Electricity")

    def test_adjustments_and_reductions(self):
        payment = PaymentService.record_payment(self.bill, self.user, 1650)
        with self.assertRaises(ValidationError):
            PaymentService.record_adjustment(payment, self.user, 100, "increase")
        with self.assertRaises(ValidationError):
            BillService.update_bill(self.bill, self.user, amount=1000)
        with self.assertRaises(ValidationError):
            BillService.update_bill(self.bill, self.user, currency="USD")
        with self.assertRaises(ValidationError):
            PaymentService.record_payment(self.bill, self.user, "0.005")

    def test_void_reopens_reminders_and_reconciles_reports(self):
        payment = PaymentService.record_payment(self.bill, self.user, 1650)
        self.assertFalse(self.bill.reminders.filter(status="PENDING").exists())
        PaymentService.void_payment(payment, self.user)
        self.assertTrue(self.bill.reminders.filter(status="PENDING").exists())
        result = AnalyticsService.get_payments_metrics(self.home)
        self.assertEqual(result["total_amount_settled"], "1500.00")
        self.assertEqual(result["gross"], "3150.00")
        self.assertContains(
            self.client.get("/reports/export/?type=payments&format=csv"), "Payments,,,1500.00"
        )

    def test_failed_receipt_and_retry(self):
        data = dict(action="record_payment", request_key=str(uuid4()), amount="100", payment_method="UPI")
        with patch.object(PaymentService, "attach_receipt", side_effect=OSError("offline")):
            response = self.client.post(
                self.url,
                {**data, "receipt_file": SimpleUploadedFile("file.pdf", b"%PDF-fixture")},
                follow=True,
            )
        self.assertContains(response, "Retry only the receipt")
        self.client.post(self.url, data)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total_paid, 1600)
        self.assertEqual(self.bill.payments.count(), 2)

    def test_home_selection_and_stale_tab(self):
        new = Household.objects.create(name="Other", created_by=self.user)
        HouseholdMembership.objects.create(user=self.user, household=new)
        self.client.get(f"/household/?household={self.home.pk}")
        for url in ("/dashboard/", "/bills/upload/", "/reports/", "/recurring/", "/insights/", "/assistant/"):
            self.assertEqual(self.client.get(url).context["household"], self.home)
        self.client.get(f"/dashboard/?household={new.pk}")
        self.assertNotContains(self.client.get("/bills/"), "Electricity")
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.client.post("/bills/upload/", {"home_id": self.home.pk}).status_code, 409)

    def test_notification_uses_remaining_and_retries_once(self):
        reminder = self.bill.reminders.first()
        with patch(
            "apps.reminders.services.dispatcher.EmailChannel.send", return_value=(False, "", "offline")
        ):
            NotificationDispatcherService.dispatch(reminder)
            NotificationDispatcherService.dispatch(reminder, 2)
        self.assertIn("1650", InAppNotification.objects.get(reminder=reminder).message)

    def test_split_and_reimbursement_separate_from_provider(self):
        path = self.url + "tools/"
        self.client.post(path, {"action": "split", "people": [self.user.pk, self.other.pk]})
        self.assertEqual(BillShare.objects.count(), 2)
        PaymentService.record_payment(self.bill, self.user, 1650)
        self.client.post(
            path, {"action": "reimburse", "sender": self.other.pk, "recipient": self.user.pk, "amount": "100"}
        )
        self.assertEqual(Reimbursement.objects.get().amount, 100)
        self.bill.refresh_from_db()
        self.assertEqual(self.bill.total_paid, 3150)
        self.assertContains(self.client.get(self.url), "1475.00")

    def test_planning_and_schedule(self):
        schedule = RecurringSchedule.objects.create(
            household=self.home,
            created_by=self.user,
            category="OTHER",
            provider_name="Gas",
            expected_amount=600,
            interval_count=2,
            variable=True,
            next_due_date=self.today,
        )
        self.assertEqual(
            AnalyticsService.get_recurring_metrics(self.home)["estimated_monthly_recurring_total"], "300.00"
        )
        self.assertEqual(RecurringScheduleService.generate_due_occurrences(), [])
        self.client.post("/plan/", {"category": "OTHER", "limit": "500"})
        self.assertEqual(Budget.objects.get().limit, 500)
        self.client.post(
            "/recurring/", {"action": "skip", "schedule_id": schedule.pk, "due": self.today.isoformat()}
        )
        schedule.refresh_from_db()
        self.assertGreater(schedule.next_due_date, self.today)
        self.assertContains(self.client.get("/plan/"), "Before payday")
        self.assertContains(self.client.get("/library/?q=Electricity"), "Electricity")

    def test_postpone_overdue_and_custom_range(self):
        other = BillService.create_bill(self.home, self.user, "Water", 500, self.today - timedelta(days=1))
        Bill.objects.filter(pk=other.pk).update(status="OVERDUE")
        moved = BillService.update_bill(other, self.user, due_date=self.today + timedelta(days=10))
        self.assertEqual(moved.status, "PENDING")
        self.assertEqual(
            self.client.get("/reports/?date_from=2026-01-01&date_to=2026-01-31").context["preset"], "custom"
        )

    def test_new_account_setup(self):
        fresh = User.objects.create_user(username="fresh", email="fresh@example.com")
        self.client.force_login(fresh)
        self.client.get("/bills/upload/", follow=True)
        self.assertFalse(fresh.household_memberships.exists())
        response = self.client.post("/settings/", {"action": "create", "name": "First"})
        self.assertRedirects(response, "/bills/upload/")

    def test_default_and_custom_payment_reports_use_net(self):
        self.assertContains(
            self.client.get("/reports/?date_from=2025-01-04&date_to=2025-04-01"),
            "type=payments&date_from=2025-01-04&date_to=2025-04-01",
            count=3,
        )
        response = self.client.get("/reports/export/?date_from=2025-02-01&date_to=2025-01-01")
        self.assertEqual(response.status_code, 400)

    def test_many_bills_have_bounded_list_and_trend_queries(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.ai.services.spending_insights_service import SpendingInsightsService

        dates = self.today
        for n in (10, 100, 1000):
            Bill.objects.bulk_create(
                [
                    Bill(
                        household=self.home,
                        uploaded_by=self.user,
                        provider_name=f"Company {i}",
                        amount=10,
                        outstanding_balance=10,
                        due_date=dates,
                    )
                    for i in range(n)
                ]
            )
            with CaptureQueriesContext(connection) as q:
                page = self.client.get("/bills/")
            self.assertLessEqual(len(q), 15)
            self.assertLessEqual(len(page.context["page"]), 20)
            with self.assertNumQueries(1):
                self.assertEqual(len(AnalyticsService.get_spending_trends(self.home, 6)), 6)
            with self.assertNumQueries(1):
                SpendingInsightsService.get_increasing_bills_and_rate_hikes(self.home)

    def test_duplicate_manual_entry_requires_review(self):
        data = {
            "provider_name": "Electricity",
            "amount": "3150",
            "due_date": self.bill.due_date.isoformat(),
            "action": "manual_bill",
        }
        response = self.client.post("/bills/upload/", data)
        self.assertContains(response, "Possible duplicate")
        self.assertEqual(Bill.objects.count(), 1)

    def test_invitation_revoke(self):
        user = User.objects.create_user(username="temp", email="temp@example.com")
        self.client.post("/household/", {"username_or_email": user.email})
        item = self.home.invitation_set.get()
        self.client.post("/settings/", {"action": "revoke", "id": item.pk})
        self.client.force_login(user)
        self.assertEqual(self.client.post("/settings/", {"action": "accept", "id": item.pk}).status_code, 404)
        self.assertFalse(self.home.is_member(user))

    def test_snooze(self):
        r = self.bill.reminders.filter(remind_at__lt=self.bill.due_date).first()
        self.client.post(
            self.url + "tools/", {"id": r.pk, "action": "snooze", "until": self.bill.due_date.isoformat()}
        )
        r.refresh_from_db()
        self.assertEqual(r.remind_at, self.bill.due_date)

    def test_global_search_and_combined_mode(self):
        home = Household.objects.create(name="Second", created_by=self.user)
        HouseholdMembership.objects.create(user=self.user, household=home)
        BillService.create_bill(home, self.user, "Electricity 2", 200, self.today)
        response = self.client.get(f"/search/?q=Electricity&household={self.home.pk}")
        self.assertContains(response, "Electricity")
        self.assertNotContains(response, "Electricity 2")
        self.assertEqual(self.client.get("/search/?scope=all").context["combined"], 1850)

    def test_invited_role_and_password_recovery(self):
        from django.core import mail

        target = User.objects.create_user(
            username="invited", email="invited@example.org", password="test-account-password"
        )
        self.client.post("/household/", {"username_or_email": target.username, "role": "OWNER"})
        item = self.home.invitation_set.get()
        self.assertFalse(self.home.is_member(target))
        self.client.force_login(target)
        self.client.post("/settings/", {"action": "accept", "id": item.pk})
        self.assertTrue(self.home.is_owner(target))
        self.client.logout()
        self.client.post("/reset/", {"email": target.email})
        self.assertIn("/reset/", mail.outbox[-1].body)

    def test_void_is_traceable_across_events(self):
        from apps.audit.models import AuditEvent

        self.client.post(
            self.url, {"action": "void_payment", "payment_id": self.payment.pk, "reason": "Correction"}
        )
        events = AuditEvent.objects.filter(
            household=self.home, action__in=["PAYMENT_ADJUSTED", "PAYMENT_REVERSED"]
        )
        self.assertEqual(events.count(), 2)
        refs = {event.metadata["operation_id"] for event in events}
        self.assertEqual(len(refs), 1)
        self.assertContains(self.client.get(self.url), refs.pop()[:10])
