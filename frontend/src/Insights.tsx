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
          <b className="hp-tabular">{money(v)}</b>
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
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 14 }}>
          {items.map((x) => {
            const pct = Math.min(100, (Number(x.total_amount) / max) * 100);
            const cnt = x.bill_count ?? x.bills_count ?? 0;
            return (
              <div key={x.category_display}>
                <div className="row" style={{ margin: "0 0 6px" }}>
                  <span style={{ fontSize: 13.5, color: "var(--text-primary)" }}>
                    {x.category_display}{" "}
                    <span style={{ color: "var(--text-muted)", fontSize: 12.5 }}>
                      · {cnt} {cnt === 1 ? "bill" : "bills"}
                    </span>
                  </span>
                  <strong className="hp-tabular" style={{ fontSize: 13.5 }}>
                    {money(x.total_amount)}
                  </strong>
                </div>
                <div className="hp-progress-track" style={{ height: 7, margin: 0 }}>
                  <div
                    className="hp-progress-fill is-accent"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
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
      <small>Understand spending patterns, forecasts and downloadable statements.</small>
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
  const recNum = Math.max(0, Number(f.committed_recurring_component) || 0);
  const varNum = Math.max(0, Number(f.variable_moving_avg_component) || 0);
  const fTotal = recNum + varNum;
  const recPct = fTotal > 0 ? (recNum / fTotal) * 100 : 0;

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
            period={"over the last " + s.category_summary.period_months + " months"}
          />

          <h2 className="trend">Price increases</h2>
          {s.increasing_bills.length ? (
            s.increasing_bills.map((h, i) => (
              <div className="line" key={i}>
                <span>{h.provider_name}</span>
                <strong className="hp-tabular" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span style={{ color: "var(--text-muted)", fontWeight: 420 }}>
                    {money(h.previous_amount)} →
                  </span>
                  <span>{money(h.latest_amount)}</span>
                  <span className="hp-badge hp-badge-overdue">
                    +{h.percentage_increase}%
                  </span>
                </strong>
              </div>
            ))
          ) : (
            <Empty>No increases found.</Empty>
          )}

          <h2 className="trend">Monthly forecast</h2>
          <p style={{ margin: "6px 0 10px", fontSize: 13 }}>
            Recurring <strong className="hp-tabular">{money(f.committed_recurring_component)}</strong> · Variable{" "}
            <strong className="hp-tabular">{money(f.variable_moving_avg_component)}</strong>
          </p>
          {fTotal > 0 && (
            <div className="hp-ov-segment-track" style={{ height: 8, marginBottom: 12 }}>
              <div
                className="hp-ov-segment hp-ov-segment-upcoming"
                style={{ width: `${recPct}%`, cursor: "default" }}
                title={`Recurring: ${money(recNum)}`}
              />
              <div
                className="hp-ov-segment"
                style={{
                  width: `${100 - recPct}%`,
                  background: "var(--chart-bar)",
                  cursor: "default",
                }}
                title={`Variable estimate: ${money(varNum)}`}
              />
            </div>
          )}
          <details>
            <summary>How this forecast is calculated</summary>
            <p>{f.disclosed_assumptions}</p>
          </details>
        </section>

        <section>
          <div className="row" style={{ marginTop: 0 }}>
            <h2>Spending alerts</h2>
            <Post url="/insights/generate/" values={{ household_id: app.home }} style="flow">
              <button className="hp-btn hp-btn-sm">Check for unusual spending</button>
            </Post>
          </div>
          {alerts.length ? (
            alerts.map((a) => (
              <section className="record" key={a.id} style={{ boxShadow: "none" }}>
                <div className="row" style={{ margin: "0 0 6px" }}>
                  <strong style={{ fontSize: 14 }}>{a.title}</strong>
                  <span
                    className={`hp-badge ${
                      a.severity?.toUpperCase() === "HIGH"
                        ? "hp-badge-overdue"
                        : "hp-badge-partial"
                    }`}
                  >
                    {a.severity}
                  </span>
                </div>
                <p style={{ margin: "0 0 8px", fontSize: 13 }}>{a.description}</p>
                <div className="row" style={{ margin: 0 }}>
                  <small>Generated {stamp(a.created_at)}</small>
                  <Post url={"/insights/" + a.id + "/dismiss/"}>
                    <button className="hp-btn hp-btn-sm">Dismiss</button>
                  </Post>
                </div>
              </section>
            ))
          ) : (
            <Empty>No active alerts.</Empty>
          )}
          <details style={{ marginTop: 12 }}>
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
    ["statement", "Household statement", "pdf"],
    ["payments", "Payment statement", "pdf"],
    ["bills", "Bill records", "csv"],
    ["payments", "Payment records", "csv"],
    ["overdue", "Overdue bills", "csv"],
    ["recurring", "Recurring schedules", "csv"],
  ];
  const trendMax = Math.max(
    1,
    ...d.trends.flatMap((t) => [Number(t.total_billed), Number(t.total_paid)]),
  );

  return (
    <>
      <div className="hp-card hp-card-pad" style={{ marginBottom: 20 }}>
        <form className="flow" style={{ margin: 0 }}>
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
      </div>

      <Metrics
        values={[
          ["Billed", m.total_billed, "Bills due in this period"],
          ["Settled", m.total_paid, "Paid toward those bills"],
          ["Outstanding", m.total_outstanding, "Still owed on those bills"],
          ["Overdue", m.overdue_amount, "Outstanding amount past due"],
        ]}
      />

      <section className="hp-card" style={{ marginBottom: 20, overflow: "hidden" }}>
        <div className="hp-card-head">
          <div>
            <h2 className="hp-card-title">Download reports</h2>
            <p className="hp-card-desc">Export statements and spreadsheets directly from your household records.</p>
          </div>
        </div>
        <div style={{ padding: "0 24px 16px" }}>
          {exports.map(([type, label, format]) => (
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
              <span>
                {label}
                <small>
                  {["overdue", "recurring"].includes(type)
                    ? "Current"
                    : "Selected period"}
                </small>
              </span>
              <span className="hp-badge hp-badge-neutral">
                {format.toUpperCase()} ↓
              </span>
            </a>
          ))}
        </div>
      </section>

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
              <strong className="hp-tabular">{money(v.total_amount)}</strong>
            </div>
          ))}
        </section>

        <section>
          <h2>Six-month trend</h2>
          <small>Full amount / paid so far, grouped by due month</small>
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            {d.trends.map((t) => {
              const billedPct = (Number(t.total_billed) / trendMax) * 100;
              const paidPct = (Number(t.total_paid) / trendMax) * 100;
              return (
                <div key={t.label}>
                  <div className="row" style={{ margin: "0 0 4px", fontSize: 13 }}>
                    <span>{t.label}</span>
                    <strong className="hp-tabular">
                      {money(t.total_billed)} /{" "}
                      <span style={{ color: "var(--success)" }}>
                        {money(t.total_paid)}
                      </span>
                    </strong>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <div className="hp-progress-track" style={{ height: 5, margin: 0 }}>
                      <div
                        className="hp-progress-fill is-accent"
                        style={{ width: `${Math.min(100, billedPct)}%` }}
                      />
                    </div>
                    <div className="hp-progress-track" style={{ height: 5, margin: 0 }}>
                      <div
                        className="hp-progress-fill"
                        style={{ width: `${Math.min(100, paidPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <h2 className="trend">Current commitments</h2>
          <small>As of today, regardless of the report dates.</small>
          <p style={{ margin: "8px 0 4px", fontSize: 13.5 }}>
            {d.recurring.active_schedules_count} recurring ·{" "}
            <strong className="hp-tabular">
              {money(d.recurring.estimated_monthly_recurring_total)}
            </strong>{" "}
            monthly
          </p>
          <p style={{ margin: 0, fontSize: 13.5 }}>
            <strong className="hp-tabular">
              {money(d.obligations.due_next_week_total)}
            </strong>{" "}
            due in the next seven days
          </p>

          <h2 className="trend">Payments</h2>
          <small>
            Payments made in this period, even for bills due in other months. Net includes adjustments.
          </small>
          <p style={{ margin: "8px 0 10px", fontSize: 13.5 }}>
            {money(p.gross)} gross · {money(p.adjustments)} adjustments ·{" "}
            <strong className="hp-tabular">{money(p.total_amount_settled)} net</strong>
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
              <strong className="hp-tabular">{money(x.amount)}</strong>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
