import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, CalendarCheck2 } from "lucide-react";
import { app, money, type Bill } from "../../api";
import { billCount, relativeUpcomingLabel } from "./types";

export function UpcomingTimeline({
  bills,
  pendingCount,
  assignedToMeCount,
}: {
  bills: Bill[];
  pendingCount: number;
  assignedToMeCount: number;
}) {
  // Group upcoming bills chronologically by due date.
  const groups: { due: string; items: Bill[] }[] = [];
  for (const bill of bills) {
    const last = groups[groups.length - 1];
    if (last && last.due === bill.due) {
      last.items.push(bill);
    } else {
      groups.push({ due: bill.due, items: [bill] });
    }
  }

  return (
    <section className="hp-ov-card" aria-label="Upcoming bills timeline">
      <div className="hp-ov-card-head hp-ov-card-head-plain">
        <div>
          <h2 className="hp-ov-card-title">Upcoming bills</h2>
          <p className="hp-ov-card-subtitle">
            {pendingCount > bills.length
              ? `Next ${bills.length} of ${pendingCount} · Remaining balances`
              : "Bills in due date order · Remaining balances"}
          </p>
        </div>
        <a className="hp-ov-card-link" href="/plan/">
          <span>Planner</span>
          <ArrowUpRight aria-hidden="true" />
        </a>
      </div>

      {groups.length > 0 ? (
        <div className="hp-ov-timeline">
          {groups.map((group) => {
            const { label, tone } = relativeUpcomingLabel(group.due, app.today);
            return (
              <div key={group.due} className="hp-ov-tl-group">
                <div className="hp-ov-tl-header">
                  <span
                    className={`hp-ov-tl-date${
                      tone === "today"
                        ? " is-today"
                        : tone === "soon"
                          ? " is-soon"
                          : ""
                    }`}
                  >
                    {label}
                  </span>
                  <span className="hp-ov-tl-rule" aria-hidden="true" />
                </div>

                <div className="hp-ov-tl-items">
                  {group.items.map((b) => (
                    <Link
                      key={b.id}
                      className="hp-ov-tl-item"
                      to={`/bills/${b.id}`}
                    >
                      <div className="hp-ov-tl-item-info">
                        <span className="hp-ov-tl-item-name">{b.name}</span>
                        <span className="hp-ov-tl-item-sub">
                          {b.category}
                          {b.status === "PARTIALLY_PAID" ? " · Part paid" : ""}
                        </span>
                      </div>
                      <strong className="hp-ov-tl-item-amount">
                        {money(b.balance, b.currency)}
                      </strong>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="hp-ov-empty-inline">
          <span className="hp-ov-empty-icon" aria-hidden="true">
            <CalendarCheck2 />
          </span>
          <div>
            <strong>No upcoming bills</strong>
            <span>Nothing scheduled for today or later.</span>
          </div>
        </div>
      )}

      <Link
        className="hp-ov-assigned-link"
        to="/bills?who=me&status=OPEN"
      >
        <span>Assigned to me</span>
        <strong>
          {billCount(assignedToMeCount)} open
          <ArrowRight aria-hidden="true" />
        </strong>
      </Link>
    </section>
  );
}
