import { useState, useEffect } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { app, money, date } from "./api";
import { data, Post, Options, Empty } from "./shared";

type Entry = {
  id: number;
  name: string;
  paid?: boolean;
  estimate?: boolean;
  amount: string;
  date?: string;
};

type Plan = {
  first: string;
  prev: string;
  end: string;
  payday: string;
  confirmed: string;
  estimated: string;
  due: Entry[];
  estimates: Entry[];
  owner: boolean;
  days: { day: number; items: Entry[] }[];
  budgets: {
    label: string;
    total: string;
    limit: string;
    diff: string;
    over: boolean;
    bills: { id: number; provider_name: string; amount: string }[];
  }[];
};

function Item({ item }: { item: Entry }) {
  const b = item;
  const cls = `planItem${b.estimate ? " estimate" : ""}${b.paid ? " is-paid" : ""}`;
  return (
    <a
      className={cls}
      href={(b.estimate ? "/recurring/" : "/bills/") + b.id + "/"}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
        {b.date && date(b.date) + " · "}
        {b.name}
      </span>
      <strong className="hp-tabular" style={{ flexShrink: 0 }}>
        {b.paid ? "Paid" : (b.estimate ? "Est. " : "") + money(b.amount)}
      </strong>
    </a>
  );
}

export function Planner() {
  const d = data as Plan;
  const [agenda, set] = useState(matchMedia("(max-width: 760px)").matches);
  useEffect(() => {
    const media = matchMedia("(max-width: 760px)");
    function adapt() {
      set(media.matches);
    }
    media.addEventListener("change", adapt);
    return () => media.removeEventListener("change", adapt);
  }, []);

  const month = new Date(d.first + "T12:00:00").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
  const events = d.days.filter((day) => day.items.length);

  return (
    <>
      <div className="row">
        <div>
          <h1>Planner</h1>
          <small>
            Track confirmed due dates, recurring estimates and monthly category budgets.
          </small>
        </div>
        <a className="hp-btn hp-btn-sm" href="#budgets">
          Category budgets ↓
        </a>
      </div>

      <section className="figures" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div>
          <small>Before payday · {date(d.payday)}</small>
          <b className="hp-tabular">{money(d.confirmed)}</b>
          <small>Confirmed unpaid bills, including overdue balances</small>
        </div>
        <div>
          <small>Additional estimates</small>
          <b className="hp-tabular">{money(d.estimated)}</b>
          <small>
            {d.estimates.length
              ? d.estimates.length + " scheduled before payday, counted separately"
              : "No extra bills expected before payday"}
          </small>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <details style={{ border: 0, padding: 0 }}>
            <summary style={{ fontSize: 13.5, fontWeight: 540 }}>
              Bills & estimates ({d.due.length + d.estimates.length})
            </summary>
            <div style={{ marginTop: 8, maxHeight: 220, overflowY: "auto" }}>
              {[...d.due, ...d.estimates].map((b, i) => (
                <Item item={b} key={i} />
              ))}
            </div>
          </details>
        </div>
      </section>

      <div className="row wrap" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 8 }}>
          <a
            className="hp-btn hp-btn-sm"
            aria-label="Previous month"
            href={"?month=" + d.prev.slice(0, 7)}
          >
            <ArrowLeft />
          </a>
          <h2 style={{ minWidth: 145, textAlign: "center" }}>{month}</h2>
          <a
            className="hp-btn hp-btn-sm"
            aria-label="Next month"
            href={"?month=" + d.end.slice(0, 7)}
          >
            <ArrowRight />
          </a>
        </div>
        <div className="flow" style={{ margin: 0 }}>
          <a className="hp-btn hp-btn-sm" href="/plan/">
            Today
          </a>
          <button type="button" className="hp-btn hp-btn-sm" onClick={() => set(!agenda)}>
            {agenda ? "Calendar view" : "Agenda view"}
          </button>
        </div>
      </div>

      {agenda ? (
        <div className="hp-card" style={{ overflow: "hidden" }}>
          {events.length ? (
            events.map((day) => (
              <section
                key={day.day}
                style={{
                  padding: "14px 20px",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <strong style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                  {day.day} {month}
                </strong>
                <div style={{ marginTop: 6 }}>
                  {day.items.map((b, i) => (
                    <Item key={i} item={b} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <Empty>No bills due this month.</Empty>
          )}
        </div>
      ) : (
        <div className="calendar">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <small key={day}>{day}</small>
          ))}
          {d.days.map(({ day, items }, i) => (
            <div
              key={i}
              className={
                d.first.slice(0, 8) + String(day).padStart(2, "0") === app.today
                  ? "today"
                  : ""
              }
            >
              {day ? (
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 540,
                    color: "var(--text-secondary)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {day}
                </span>
              ) : (
                ""
              )}
              {items.map((b, j) => (
                <Item item={b} key={j} />
              ))}
            </div>
          ))}
        </div>
      )}

      <section id="budgets" className="hp-card" style={{ marginTop: 28, overflow: "hidden" }}>
        <div className="hp-card-head">
          <div>
            <h2 className="hp-card-title">Category budgets · {month}</h2>
            <p className="hp-card-desc">
              Includes paid and open bills grouped by due month. Estimates are excluded.
            </p>
          </div>
        </div>
        {d.budgets.map((b) => {
          const totalNum = Number(b.total) || 0;
          const limitNum = Number(b.limit) || 0;
          const pct = limitNum > 0 ? Math.min(100, (totalNum / limitNum) * 100) : 0;
          const overAmt = b.over && limitNum > 0 ? totalNum - limitNum : 0;
          return (
            <details key={b.label} className="hp-disclosure">
              <summary>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                    <span>{b.label}</span>
                    <span className="hp-tabular">
                      <strong>{money(b.total)}</strong>
                      {limitNum > 0 && (
                        <span style={{ color: "var(--text-muted)", fontWeight: 420 }}>
                          {" "}
                          / {money(b.limit)}
                        </span>
                      )}
                    </span>
                  </div>
                  {limitNum > 0 && (
                    <div
                      className="hp-progress-track"
                      style={{ height: 6, margin: "8px 0 4px" }}
                    >
                      <div
                        className={`hp-progress-fill${b.over ? " is-over" : " is-accent"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                  <small style={{ marginTop: 2 }}>
                    {b.over && overAmt > 0 ? (
                      <span className="late">{money(overAmt)} over budget</span>
                    ) : limitNum > 0 ? (
                      `${money(Math.max(0, limitNum - totalNum))} remaining`
                    ) : (
                      "No monthly limit set"
                    )}
                  </small>
                </div>
              </summary>
              <div className="hp-disclosure-body">
                <p style={{ margin: "0 0 10px", fontSize: 13 }}>
                  {Number(b.diff) === 0
                    ? "Same total as the previous month"
                    : money(Math.abs(Number(b.diff))) +
                      (Number(b.diff) > 0 ? " more" : " less") +
                      " than the previous month"}
                </p>
                {b.bills.map((x) => (
                  <a className="line" key={x.id} href={"/bills/" + x.id + "/"}>
                    <span>{x.provider_name}</span>
                    <strong className="hp-tabular">{money(x.amount)}</strong>
                  </a>
                ))}
              </div>
            </details>
          );
        })}
        {d.owner && (
          <div style={{ padding: "16px 24px", borderTop: "1px solid var(--border-subtle)", background: "var(--surface-subtle)" }}>
            <Post>
              <label>
                Category
                <select name="category">
                  <Options items={app.categories} />
                </select>
              </label>
              <label>
                Monthly limit (₹)
                <input name="limit" type="number" min="0" step=".01" required />
                <small>Applies every month. Enter 0 to remove the limit.</small>
              </label>
              <button className="primary">Save budget</button>
            </Post>
          </div>
        )}
      </section>
    </>
  );
}
