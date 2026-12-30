from unittest.mock import patch
from uuid import uuid4

from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.households.models import Household, HouseholdMembership


class PreviewTest(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="sam", email="sam@example.org")
        self.home = Household.objects.create(name="Test", created_by=self.user)
        HouseholdMembership.objects.create(
            household=self.home, user=self.user, role="OWNER"
        )
        self.client.force_login(self.user)

    def test_ledger_payment_and_membership(self):
        response = self.client.post(
            "/preview/data/upload/",
            {
                "action": "manual_bill",
                "home_id": self.home.pk,
                "category": "GAS",
                "provider_name": "City Gas",
                "amount": "1200",
                "due_date": timezone.localdate(),
            },
        ).json()
        self.assertIn("saved", response)
        detail = f"/preview/data/bills/{response['saved']}/"
        payload = {
            "home_id": self.home.pk,
            "action": "record_payment",
            "amount": "200",
            "request_key": str(uuid4()),
            "payment_method": "CASH",
        }
        self.assertTrue(self.client.post(detail, payload).json()["saved"])
        self.client.post(detail, payload)
        self.assertEqual(self.client.get(detail).json()["balance"], "1000.00")
        summary = self.client.get("/preview/data/overview").json()
        self.assertEqual(summary["metrics"]["open_total"], "1000.00")
        self.assertEqual(
            self.client.get("/preview/data/bills/?status=PARTIALLY_PAID").json()[
                "count"
            ],
            1,
        )
        other = Household.objects.create(name="Separate", created_by=self.user)
        HouseholdMembership.objects.create(
            household=other, user=self.user, role="OWNER"
        )
        self.client.get("/preview/", {"household": other.pk})
        self.assertEqual(self.client.get(detail).status_code, 404)
        self.assertEqual(self.client.post(detail, payload).status_code, 409)
        self.assertFalse(self.client.get("/preview/data/bills/").json()["rows"])

    @patch("apps.dashboard.templatetags.react_pages.finders.find", return_value="app.js")
    def test_react_page_context_for_empty_household(self, _bundle):
        for path, screen in (
            ("/plan/", "plan"),
            ("/recurring/", "recurring-list"),
            ("/library/", "library"),
            ("/notifications/", "notifications-inbox"),
            ("/reports/", "reports"),
            ("/audit/", "audit-log"),
            ("/settings/", "workspace"),
        ):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertContains(response, 'id="root"')
                self.assertContains(response, f'"screen": "{screen}"')
                self.assertContains(response, f'"home": {self.home.pk}')

    def test_reject_stale_tab_reads(self):
        response = self.client.get(
            "/preview/data/overview",
            headers={"X-HomePilot-Household": str(self.home.pk + 1)},
        )
        self.assertEqual(response.status_code, 409)
