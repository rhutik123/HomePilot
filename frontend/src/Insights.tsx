import { app, money } from "./api";
import { data, screen, Post, stamp, Empty } from "./shared";
type Category = {
  category_display: string;
  total_amount: string;
  bill_count?: number;
  bills_count?: number;
};
type Obligations = {
  due_next_week_count: number;
  due_next_week_total: string;
  total_outstanding_amount: string;
  overdue_total: string;
};
type Summary = {
  monthly_comparison: {
    current_total_billed: string;
    current_total_paid: string;
    previous_total_billed: string;
    percentage_change: string;
    current_month: string;
  };
  category_summary: { categories: Category[]; period_months: number };
  forecast: {
    projected_monthly_spend: string;
    committed_recurring_component: string;
    variable_moving_avg_component: string;
    disclosed_assumptions: string;
  };
  upcoming_obligations: Obligations;
  increasing_bills: {
    provider_name: string;
    previous_amount: string;
    latest_amount: string;
    percentage_increase: string;
  }[];
};
function Metrics({ values }: { values: [string, string, string][] }) {
  return (
    <div className="figures">
      {values.map(([label, v, hint]) => (
        <div key={label}>
          <small>{label}</small>
          <b>{money(v)}</b>
          <small>{hint}</small>
        </div>
      ))}
    </div>
  );
}
function Categories({ items, period }: { items: Category[]; period: string }) {
  const max = Math.max(1, ...items.map((x) => Number(x.total_amount)));
  return (
    <>
      <h2>By category</h2>
      <small>
        Billed {period} · Bars compare each category with the largest.
      </small>
      {items.length ? (
        items.map((x) => (
          <div className="bar" key={x.category_display}>
            <div className="row">
              <span>
                {x.category_display} · {x.bill_count ?? x.bills_count}{" "}
                {(x.bill_count ?? x.bills_count) === 1 ? "bill" : "bills"}
              </span>
              <strong>{money(x.total_amount)}</strong>
            </div>
            <progress max={max} value={Number(x.total_amount)} />
          </div>
        ))
      ) : (
        <Empty>No bills in this period.</Empty>
      )}
    </>
  );
}
export function Analytics() {
  return (
    <>
      <h1>Insights</h1>
      <div className="sectionlinks">
        <a
          href="/insights/"
          aria-current={screen !== "reports" ? "page" : undefined}
        >
          Spending
        </a>
        <a
          href="/reports/"
          aria-current={screen === "reports" ? "page" : undefined}
        >
          Reports & exports
        </a>
      </div>
      {screen === "reports" ? <Reports /> : <Insights />}
    </>
  );
}
function Insights() {
  const {
    summary: s,
    alerts,
    explanation,
  } = data as {
    summary: Summary;
    alerts: {
      id: number;
      title: string;
      description: string;
      created_at: string;
      severity: string;
    }[];
    explanation: string;
  };
  const m = s.monthly_comparison,
    f = s.forecast,
    o = s.upcoming_obligations;
  return (
    <>
      <Metrics
        values={[
          [
            new Date(m.current_month + "-01T12:00:00").toLocaleDateString(
              "en-GB",
              { month: "short", year: "numeric" },
            ) + " billed",
            m.current_total_billed,
            "Full amounts due this month",
          ],
          ["Paid", m.current_total_paid, "Paid toward this month’s bills"],
          [
            "Due within 7 days",
            o.due_next_week_total,
            "Unpaid balances due today or within a week",
          ],
          [
            "Monthly forecast",
            f.projected_monthly_spend,
            "Recurring costs plus estimated variable bills",
          ],
        ]}
      />
      <div className="columns">
        <section>
          <Categories
            items={s.category_summary.categories}
            period={
              "over the last " + s.category_summary.period_months + " months"
            }
          />
          <h2 className="trend">Price increases</h2>
          {s.increasing_bills.length ? (
            s.increasing_bills.map((h, i) => (
              <div className="line" key={i}>
                {h.provider_name}
                <strong>
                  {money(h.previous_amount)} → {money(h.latest_amount)} ·{" "}
                  {h.percentage_increase}%
                </strong>
              </div>
            ))
          ) : (
            <Empty>No increases found.</Empty>
          )}
          <h2 className="trend">Forecast</h2>
          <p>
            Recurring {money(f.committed_recurring_component)} · Variable{" "}
            {money(f.variable_moving_avg_component)}
          </p>
          <details>
            <summary>How the forecast works</summary>
            <p>{f.disclosed_assumptions}</p>
          </details>
        </section>
        <section>
          <h2>Spending alerts</h2>
          <Post url="/insights/generate/" values={{ household_id: app.home }}>
            <button>Check for unusual spending</button>
          </Post>
          {alerts.length ? (
            alerts.map((a) => (
              <section className="record" key={a.id}>
                <strong>{a.title}</strong>
                <p>{a.description}</p>
                <small>
                  Generated {stamp(a.created_at)} · {a.severity}
                </small>
                <Post url={"/insights/" + a.id + "/dismiss/"}>
                  <button>Dismiss</button>
                </Post>
              </section>
            ))
          ) : (
            <Empty>No active alerts.</Empty>
          )}
          <details>
            <summary>Spending summary</summary>
            <p className="narrative">
              {explanation?.replace(/^#+ /gm, "").replaceAll("**", "")}
            </p>
          </details>
        </section>
      </div>
    </>
  );
}
type Report = {
  date_from: string;
  date_to: string;
  preset: string;
  overview: {
    total_billed: string;
    total_paid: string;
    total_outstanding: string;
    overdue_amount: string;
    settlement_rate_pct: string;
  };
  categories: Category[];
  providers: {
    provider_name: string;
    total_amount: string;
    outstanding_balance: string;
    bill_count: number;
  }[];
  trends: { label: string; total_billed: string; total_paid: string }[];
  payments_data: {
    gross: string;
    adjustments: string;
    total_amount_settled: string;
    recent_payments: {
      payment_date: string;
      provider_name: string;
      amount: string;
      paid_by: string;
      payment_method: string;
      transaction_reference: string;
    }[];
  };
  recurring: {
    estimated_monthly_recurring_total: string;
    active_schedules_count: number;
  };
  obligations: Obligations;
};
function Reports() {
  const d = data as Report,
    m = d.overview,
    p = d.payments_data;
  const exports = [
    ["statement", "pdf"],
    ["payments", "pdf"],
    ["bills", "csv"],
    ["payments", "csv"],
    ["overdue", "csv"],
    ["recurring", "csv"],
  ];
  return (
    <>
      <form className="flow">
        <label>
          Period
          <select
            name="preset"
            defaultValue={d.preset}
            onChange={(e) => {
              if (e.target.value !== "custom")
                location.assign("?preset=" + e.target.value);
            }}
          >
            <option value="this_month">This month</option>
            <option value="last_3_months">Last 90 days</option>
            <option value="last_6_months">Last 180 days</option>
            <option value="this_year">This year</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label>
          From
          <input type="date" name="date_from" defaultValue={d.date_from} />
        </label>
        <label>
          Until
          <input type="date" name="date_to" defaultValue={d.date_to} />
        </label>
        <button className="primary">Apply dates</button>
      </form>
      <Metrics
        values={[
          ["Billed", m.total_billed, "Bills due in this period"],
          ["Settled", m.total_paid, "Paid toward those bills"],
          ["Outstanding", m.total_outstanding, "Still owed on those bills"],
          ["Overdue", m.overdue_amount, "Outstanding amount past due"],
        ]}
      />
      <details>
        <summary>Download reports</summary>
        {exports.map(([type, format]) => (
          <a
            key={type + format}
            className="line"
            href={
              "/reports/export/?household=" +
              app.home +
              "&type=" +
              type +
              "&format=" +
              format +
              (["overdue", "recurring"].includes(type)
                ? ""
                : "&date_from=" + d.date_from + "&date_to=" + d.date_to)
            }
          >
            {type} ·{" "}
            {["overdue", "recurring"].includes(type)
              ? "current"
              : "selected period"}{" "}
            <b>{format.toUpperCase()} ↓</b>
          </a>
        ))}
      </details>
      <div className="columns">
        <section>
          <Categories items={d.categories} period="in the selected period" />
          <h2 className="trend">By provider</h2>
          {d.providers.map((v, i) => (
            <div key={i} className="line">
              <span>
                {v.provider_name}
                <small>
                  {v.bill_count} {v.bill_count === 1 ? "bill" : "bills"} ·{" "}
                  {money(v.outstanding_balance)} left
                </small>
              </span>
              {money(v.total_amount)}
            </div>
          ))}
        </section>
        <section>
          <h2>Six-month trend</h2>
          <small>Full amount / paid so far, grouped by due month</small>
          {d.trends.map((t) => (
            <div key={t.label} className="line">
              {t.label}
              <strong>
                {money(t.total_billed)} / {money(t.total_paid)}
              </strong>
            </div>
          ))}
          <h2 className="trend">Current commitments</h2>
          <small>As of today, regardless of the report dates.</small>
          <p>
            {d.recurring.active_schedules_count} recurring ·{" "}
            {money(d.recurring.estimated_monthly_recurring_total)} monthly
          </p>
          <p>
            {money(d.obligations.due_next_week_total)} due in the next seven
            days
          </p>
          <h2 className="trend">Payments</h2>
          <small>
            Payments made in this period, even for bills due in other months.
            Net includes adjustments.
          </small>
          <p>
            {money(p.gross)} gross · {money(p.adjustments)} adjustments ·{" "}
            {money(p.total_amount_settled)} net
          </p>
          {p.recent_payments.map((x, i) => (
            <div className="line" key={i}>
              <span>
                {x.provider_name}
                <small>
                  {x.payment_date} · {x.paid_by} · {x.payment_method}{" "}
                  {x.transaction_reference}
                </small>
              </span>
              {money(x.amount)}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
