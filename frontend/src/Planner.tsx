import { useState, useEffect } from "react";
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
  return (
    <a
      className={"planItem " + (b.estimate ? "estimate" : "")}
      href={(b.estimate ? "/recurring/" : "/bills/") + b.id + "/"}
    >
      <span>
        {b.date && date(b.date) + " · "}
        {b.name}
      </span>
      <strong>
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
        <h1>Planner</h1>
        <a href="#budgets">Category budgets ↓</a>
      </div>
      <section className="plannerTop">
        <div>
          <small>Before payday · {date(d.payday)}</small>
          <h2>{money(d.confirmed)}</h2>
          <small>Unpaid bills, including overdue balances</small>
        </div>
        <div>
          <small>Additional estimates</small>
          <h2>{money(d.estimated)}</h2>
          <small>
            {d.estimates.length
              ? d.estimates.length +
                " scheduled before payday, counted separately"
              : "No extra bills expected before payday"}
          </small>
        </div>
        <details>
          <summary>
            See bills and estimates ({d.due.length + d.estimates.length})
          </summary>
          {[...d.due, ...d.estimates].map((b, i) => (
            <Item item={b} key={i} />
          ))}
        </details>
      </section>
      <div className="row wrap">
        <div className="row">
          <a aria-label="Previous month" href={"?month=" + d.prev.slice(0, 7)}>
            ←
          </a>
          <h2>{month}</h2>
          <a aria-label="Next month" href={"?month=" + d.end.slice(0, 7)}>
            →
          </a>
        </div>
        <div className="flow">
          <a href="/plan/">Today</a>
          <button onClick={() => set(!agenda)}>
            {agenda ? "Calendar" : "Agenda"}
          </button>
        </div>
      </div>
      {agenda ? (
        <>
          {events.length ? (
            events.map((day) => (
              <section className="record" key={day.day}>
                <strong>
                  {day.day} {month}
                </strong>
                {day.items.map((b, i) => (
                  <Item key={i} item={b} />
                ))}
              </section>
            ))
          ) : (
            <Empty>No bills due this month.</Empty>
          )}
        </>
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
              {day || ""}
              {items.map((b, j) => (
                <Item item={b} key={j} />
              ))}
            </div>
          ))}
        </div>
      )}
      <section id="budgets" className="trend">
        <h2>Category budgets · {month}</h2>
        <p>Includes paid and open bills by due date. Estimates excluded.</p>
        {d.budgets.map((b) => (
          <details key={b.label}>
            <summary>
              {b.label} · {money(b.total)} {b.limit && "of " + money(b.limit)}{" "}
              {b.over && <span className="late">Over budget</span>}
            </summary>
            {b.limit && (
              <progress value={Number(b.total)} max={Number(b.limit)} />
            )}
            <p>
              {Number(b.diff) === 0
                ? "Same total as the previous month"
                : money(Math.abs(Number(b.diff))) +
                  (Number(b.diff) > 0 ? " more" : " less") +
                  " than the previous month"}
            </p>
            {b.bills.map((x) => (
              <a className="line" key={x.id} href={"/bills/" + x.id + "/"}>
                {x.provider_name}
                <b>{money(x.amount)}</b>
              </a>
            ))}
          </details>
        ))}
        {d.owner && (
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
        )}
      </section>
    </>
  );
}
