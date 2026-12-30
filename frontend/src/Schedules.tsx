import { app, money } from "./api";
import {
  data,
  screen,
  stamp,
  params,
  People,
  Options,
  Post,
  Empty,
} from "./shared";

type Item = {
  id: number;
  provider_name: string;
  category: string;
  assigned_to_id: number;
  notes: string;
  expected_amount: string;
  next_due_date: string;
  end_date: string;
  variable: boolean;
  frequency: string;
  interval_count: number;
  day_of_month: number;
  is_active: boolean;
  amount: string;
  due_date: string;
  issue_date: string;
  reference_number: string;
  billing_period: string;
  currency: string;
};
function displayDate(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
function cadence(s: Item) {
  const cycle =
    s.frequency === "YEARLY"
      ? "year"
      : s.frequency === "QUARTERLY"
        ? "quarter"
        : "month";
  return s.interval_count === 1
    ? "Every " + cycle
    : "Every " + s.interval_count + " " + cycle + "s";
}
function Actions({ item: s }: { item: Item }) {
  return (
    <Post
      url="/recurring/"
      values={{ schedule_id: s.id, due: s.next_due_date }}
      confirm={"Update the schedule for " + s.provider_name + "?"}
    >
      {s.is_active && (
        <>
          <button name="action" value="skip">
            Skip next bill
          </button>
          {s.variable && (
            <label>
              <input type="checkbox" name="confirm_estimate" value="yes" />
              Use the estimated amount
            </label>
          )}
          <button name="action" value="trigger">
            Generate bill
          </button>
        </>
      )}
      <button name="action" value={s.is_active ? "pause" : "resume"}>
        {s.is_active ? "Pause" : "Resume"}
      </button>
    </Post>
  );
}
export function Schedules() {
  const d = data as {
    items: Item[];
    monthly: string;
    active: number;
    paused: number;
    missed: { id: number; name: string; period: string }[];
  };
  return (
    <>
      <div className="row">
        <div>
          <h1>Recurring bills</h1>
          <small>Manage regular commitments and generate upcoming bills on schedule.</small>
        </div>
        <a href="/recurring/create/" className="primary">
          New schedule
        </a>
      </div>
      <div className="hp-card hp-card-pad" style={{ margin: "12px 0 18px" }}>
        <small>Estimated monthly commitment</small>
        <div className="hp-ov-hero-figure hp-tabular" style={{ fontSize: 34, marginTop: 4 }}>
          {money(d.monthly)}
        </div>
        <small style={{ marginTop: 4 }}>
          All active schedules converted to a monthly average. Paused schedules are excluded.
        </small>
      </div>
      {d.missed.map((m) => (
        <Post
          key={m.id}
          values={{ action: "catch_up", schedule_id: m.id }}
          confirm="Generate missed bills for this schedule?"
        >
          <span>
            {m.name} · Missed {m.period}
          </span>
          <button>Generate missed bills</button>
        </Post>
      ))}
      <div className="sectionlinks">
        {[
          ["ALL", "All"],
          ["ACTIVE", "Active · " + d.active],
          ["PAUSED", "Paused · " + d.paused],
        ].map(([k, l]) => (
          <a
            key={k}
            aria-current={
              (params.get("status") || "ALL") === k ? "page" : undefined
            }
            href={"?status=" + k}
          >
            {l}
          </a>
        ))}
      </div>
      {!d.items.length && <Empty>No schedules in this view.</Empty>}
      {d.items.map((s) => (
        <div className="record" key={s.id}>
          <div className="row" style={{ margin: 0 }}>
            <a href={"/recurring/" + s.id + "/"} style={{ textDecoration: "none" }}>
              <strong style={{ color: "var(--text-primary)", fontSize: 14.5 }}>
                {s.provider_name}
              </strong>
              <small>
                {s.is_active
                  ? "Next " + displayDate(s.next_due_date)
                  : "Paused"}{" "}
                · {cadence(s)}
              </small>
            </a>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                className={`hp-badge ${
                  s.is_active ? "hp-badge-paid" : "hp-badge-neutral"
                }`}
              >
                {s.is_active ? "Active" : "Paused"}
              </span>
              <strong className="hp-tabular" style={{ fontSize: 14.5 }}>
                {s.variable ? "Est. " : ""}
                {money(s.expected_amount)}
              </strong>
            </div>
          </div>
          <details>
            <summary>Manage</summary>
            <a href={"/recurring/" + s.id + "/edit/"}>Edit schedule</a>
            {s.is_active && (
              <small>
                Generating creates the next bill. Skipping advances the date
                without creating one.
              </small>
            )}
            <Actions item={s} />
          </details>
        </div>
      ))}
    </>
  );
}
export function ScheduleDetail() {
  const { item: s, occurrences } = data as {
    item: Item;
    occurrences: {
      id: number;
      bill_id: number;
      period_identifier: string;
      generated_at: string;
      amount: string;
    }[];
  };
  return (
    <>
      <a href="/recurring/">← Recurring bills</a>
      <div className="row">
        <h1>{s.provider_name}</h1>
        <a href={"/recurring/" + s.id + "/edit/"}>Edit schedule</a>
      </div>
      <h2>
        {money(s.expected_amount)} {s.variable ? "estimated" : ""} ·{" "}
        {s.is_active ? "Active" : "Paused"}
      </h2>
      <p>
        Next due {displayDate(s.next_due_date)} · {cadence(s)} · Day{" "}
        {s.day_of_month} {s.end_date && " · Until " + displayDate(s.end_date)}
      </p>
      <p>
        {s.category} ·{" "}
        {app.members.find((m) => m.id === s.assigned_to_id)?.name ||
          "Unassigned"}
      </p>
      <p>{s.notes}</p>
      {s.is_active && (
        <small>
          Generating creates the next bill. Skipping advances the date without
          creating one.
        </small>
      )}
      <Actions item={s} />
      <h2>Generated bills</h2>
      {occurrences.length ? (
        occurrences.map((o) => (
          <a className="line" href={"/bills/" + o.bill_id + "/"} key={o.id}>
            {o.period_identifier} · {stamp(o.generated_at)}
            <b>{money(o.amount)}</b>
          </a>
        ))
      ) : (
        <Empty>No bills generated yet.</Empty>
      )}
    </>
  );
}
export function Editor() {
  const { item: s, frequencies } = data as {
    item: Item;
    frequencies: string[][];
  };
  const bill = screen === "bill-edit";
  return (
    <>
      <a href={bill ? "/bills/" + s.id + "/" : "/recurring/"}>← Cancel</a>
      <h1>{bill ? "Edit bill" : s.id ? "Edit schedule" : "New schedule"}</h1>
      <small>
        {bill
          ? "Enter the full bill amount, including any payments already recorded."
          : "A schedule creates bill records. You still pay the provider separately."}
      </small>
      <Post style="stack">
        <label>
          Provider
          <input
            required
            name="provider_name"
            defaultValue={s.provider_name}
            maxLength={150}
          />
        </label>
        <div className="fields">
          <label>
            Category
            <select name="category" defaultValue={s.category || "OTHER"}>
              <Options items={app.categories} />
            </select>
          </label>
          <label>
            Assigned to
            <select name="assigned_to" defaultValue={s.assigned_to_id || ""}>
              <option value="">Unassigned</option>
              <People />
            </select>
          </label>
          <label>
            {bill ? "Amount" : "Expected amount"} (₹)
            <input
              type="number"
              required
              min=".01"
              step=".01"
              name={bill ? "amount" : "expected_amount"}
              defaultValue={bill ? s.amount : s.expected_amount}
            />
          </label>
          <label>
            {bill ? "Due date" : "Next due date"}
            <input
              type="date"
              required
              name={bill ? "due_date" : "next_due_date"}
              defaultValue={bill ? s.due_date : s.next_due_date}
            />
          </label>
          {bill ? (
            <>
              <label>
                Issue date
                <input
                  name="issue_date"
                  type="date"
                  defaultValue={s.issue_date || ""}
                />
              </label>
              <label>
                Billing period
                <input name="billing_period" defaultValue={s.billing_period} />
              </label>
              <label>
                Reference
                <input
                  name="reference_number"
                  defaultValue={s.reference_number}
                />
              </label>
              <label>
                Currency
                <input
                  name="currency"
                  defaultValue={s.currency}
                  pattern="INR"
                  required
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Frequency
                <select name="frequency" defaultValue={s.frequency}>
                  <Options items={frequencies} />
                </select>
              </label>
              <label>
                Repeat every (cycles)
                <input
                  name="interval_count"
                  required
                  type="number"
                  min={1}
                  defaultValue={s.interval_count || 1}
                />
                <small>
                  For every other month, choose Monthly and enter 2.
                </small>
              </label>
              <label>
                Day of month
                <input
                  name="day_of_month"
                  required
                  type="number"
                  min={1}
                  max={31}
                  defaultValue={s.day_of_month || 1}
                />
              </label>
              <label>
                End date
                <input
                  name="end_date"
                  type="date"
                  defaultValue={s.end_date || ""}
                />
              </label>
              <label>
                <input
                  name="is_active"
                  type="checkbox"
                  defaultChecked={s.is_active ?? true}
                />
                Active
              </label>
              <label>
                <input
                  name="variable"
                  type="checkbox"
                  defaultChecked={s.variable}
                />
                Amount varies by bill
              </label>
            </>
          )}
        </div>
        <label>
          Notes
          <textarea name="notes" defaultValue={s.notes} />
        </label>
        <button className="primary">Save {bill ? "bill" : "schedule"}</button>
      </Post>
    </>
  );
}
