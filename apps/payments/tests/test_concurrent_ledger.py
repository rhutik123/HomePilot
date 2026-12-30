"""Run against PostgreSQL to exercise real row locks on independent connections."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest import skipUnless

from django.core.exceptions import ValidationError
from django.db import connection, connections
from django.test import TransactionTestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.bills.services.bill_service import BillService
from apps.households.models import Household, HouseholdMembership
from apps.payments.services.payment_service import PaymentService


@skipUnless(connection.vendor == "postgresql", "Requires PostgreSQL row locks")
class ConcurrentLedger(TransactionTestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="concurrent", email="concurrent@example.org")
        home = Household.objects.create(name="Concurrency", created_by=self.owner)
        HouseholdMembership.objects.create(household=home, user=self.owner, role="OWNER")
        self.bill = BillService.create_bill(home, self.owner, "Electricity", 100, timezone.localdate())

    def race(self, second):
        start = Barrier(2, timeout=10)

        def run(fn):
            try:
                start.wait()
                fn()
                return "posted"
            except ValidationError:
                return "rejected"
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(
                pool.map(run, [lambda: PaymentService.record_payment(self.bill, self.owner, 80), second])
            )
        self.bill.refresh_from_db()
        self.assertCountEqual(outcomes, ["posted", "rejected"])
        self.assertEqual(self.bill.total_paid, sum(p.net_amount for p in self.bill.payments.all()))
        self.assertEqual(self.bill.amount, self.bill.total_paid + self.bill.outstanding_balance)

    def test_two_payments(self):
        self.race(lambda: PaymentService.record_payment(self.bill, self.owner, 80))

    def test_edit_vs_payment(self):
        self.race(lambda: BillService.update_bill(self.bill, self.owner, amount=50))
