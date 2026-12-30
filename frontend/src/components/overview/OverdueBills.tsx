import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, ChevronRight } from "lucide-react";
import { app, date, money, type Bill } from "../../api";
import { CategoryIcon } from "../ui/CategoryIcon";
import { relativeOverdue } from "./types";

export function OverdueBills({
  bills,
  overdueCount,
}: {
  bills: Bill[];
  overdueCount: number;
}) {
  return (
    <section className="hp-ov-card" aria-label="Overdue bills needing attention">
      <div className="hp-ov-card-head hp-ov-card-head-plain">
        <div>
          <h2 className="hp-ov-card-title">Needs attention</h2>
          <p className="hp-ov-card-subtitle">
            {overdueCount > 0
              ? "Remaining balances on bills past their due date."
              : "Bills requiring immediate payment appear here."}
          </p>
        </div>
        {overdueCount > 0 && (
          <Link className="hp-ov-card-link" to="/bills?status=OVERDUE">
            <span>View all {overdueCount}</span>
            <ArrowRight aria-hidden="true" />
          </Link>
        )}
      </div>

      {bills.length > 0 ? (
        <>
          <div className="hp-ov-table-head" aria-hidden="true">
            <span>Provider</span>
            <span>Assigned to</span>
            <span>Overdue</span>
            <span>Balance</span>
            <span />
          </div>

          <div role="list">
            {bills.map((b) => (
              <Link
                key={b.id}
                role="listitem"
                className="hp-ov-bill-row"
                to={`/bills/${b.id}`}
              >
                <div className="hp-ov-bill-provider">
                  <CategoryIcon category={b.category} />
                  <div className="hp-ov-bill-name-wrap">
                    <span className="hp-ov-bill-name">{b.name}</span>
                    <span className="hp-ov-bill-cat">
                      {b.category}
                      {b.status === "PARTIALLY_PAID" ? " · Part paid" : ""}
                    </span>
                  </div>
                </div>

                <span className="hp-ov-bill-assignee">{b.assigned}</span>

                <div className="hp-ov-bill-overdue">
                  <span className="hp-ov-overdue-tag">
                    {relativeOverdue(b.due, app.today)}
                  </span>
                  <span className="hp-ov-overdue-date">Due {date(b.due)}</span>
                </div>

                <strong className="hp-ov-bill-amount">
                  {money(b.balance, b.currency)}
                </strong>

                <ChevronRight
                  className="hp-ov-bill-chevron"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>

          {overdueCount > bills.length && (
            <div className="hp-ov-table-note">
              Showing the {bills.length} oldest of {overdueCount} overdue bills.
            </div>
          )}
        </>
      ) : (
        <div className="hp-ov-empty-inline">
          <span className="hp-ov-empty-icon" aria-hidden="true">
            <CheckCircle2 />
          </span>
          <div>
            <strong>No overdue bills</strong>
            <span>All outstanding bills are still within their due dates.</span>
          </div>
        </div>
      )}
    </section>
  );
}
