import { BillTools, PaymentRow, type Tools, type Payment } from "./BillTools";
import { useRef, useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  app,
  base,
  date,
  documentUrl,
  money,
  submit,
  useData,
  type Bill,
} from "./api";

function Ledger({ rows, back = "" }: { rows: Bill[]; back?: string }) {
  useEffect(() => {
    if (location.hash.startsWith("#bill-"))
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "center" });
  }, [rows]);
  if (!rows.length) return <p className="muted">No bills to show.</p>;
  return (
    <div className="ledger">
      <div className="bill labels">
        <span>Provider</span>
        <span>Assigned to</span>
        <span>Due date</span>
        <span>Balance</span>
      </div>
      {rows.map((b) => {
        const paid = b.status === "PAID";
        const late = !paid && b.due < app.today;
        return (
          <Link
            key={b.id}
            id={"bill-" + b.id}
            className="bill"
            to={"/bills/" + b.id + back}
          >
            <strong>
              {b.name}
              <small>
                {b.category}
                {b.status === "PARTIALLY_PAID" ? " · Part paid" : ""}
              </small>
            </strong>
            <span>{b.assigned}</span>
            <span className={late ? "late" : ""}>
              {date(b.due)}
              {late && " · Overdue"}
            </span>
            <strong>
              {money(paid ? b.amount : b.balance, b.currency)}
              {paid && <small>Paid</small>}
            </strong>
            <ChevronRight />
          </Link>
        );
      })}
    </div>
  );
}
type Summary = {
  metrics: {
    open_total: string;
    overdue_total: string;
    pending_total: string;
    overdue_count: number;
    pending_count: number;
    assigned_to_me_count: number;
  };
  overdue: Bill[];
  upcoming: Bill[];
  payday: string;
  before: string;
  history: { month: string; total: string }[];
};
export function Overview() {
  const { data: d, error } = useData<Summary>(base + "overview");
  if (!d) return <p>{error?.message || "Loading overview…"}</p>;
  const m = d.metrics;
  const billCount = (n: number) => n + (n === 1 ? " bill" : " bills");
  const max = Math.max(...d.history.map((x) => Number(x.total)), 1);
  return (
    <div className="page">
      <small>
        {new Date(app.today + "T12:00:00").toLocaleDateString("en-GB", {
          dateStyle: "full",
        })}
      </small>
      <h1>{app.homes.find((h) => h.id === app.home)?.name}</h1>
      <section className="summary">
        <Link to="/bills?status=OPEN">
          Outstanding balance<b>{money(m.open_total)}</b>
          <small>Overdue and upcoming balances combined</small>
        </Link>
        <Link to="/bills?status=OVERDUE">
          Overdue
          <b className={m.overdue_count ? "late" : ""}>
            {money(m.overdue_total)}
          </b>
          <small>{billCount(m.overdue_count)} past the due date</small>
        </Link>
        <Link to="/bills?status=PENDING">
          Upcoming
          <b>{money(m.pending_total)}</b>
          <small>{billCount(m.pending_count)} due today or later</small>
        </Link>
        <a href="/plan/">
          Before payday <ArrowUpRight />
          <b>{money(d.before)}</b>
          <small>Due before {date(d.payday)}, including overdue bills</small>
        </a>
      </section>
      <div className="split">
        <div>
          <div className="row">
            <h2>Needs attention</h2>
            <Link to="/bills?status=OVERDUE">All overdue →</Link>
          </div>
          {d.overdue.length ? (
            <>
              {m.overdue_count > d.overdue.length && (
                <p className="muted">
                  Showing the {d.overdue.length} oldest of {m.overdue_count}{" "}
                  overdue bills.
                </p>
              )}
              <Ledger rows={d.overdue} />
            </>
          ) : (
            <p>
              No overdue bills. <Link to="/bills/upload/">Add a bill</Link>
            </p>
          )}
          {d.history.length > 0 && (
            <section className="trend">
              <div className="row">
                <h2>Billed by due month</h2>
                <a href="/insights/">Insights ↗</a>
              </div>
              <p className="muted">
                Full bill amounts, including paid bills. This month only
                includes bills due through today.
              </p>
              <div className="chart">
                {d.history.map((x) => (
                  <div key={x.month}>
                    <small>{money(x.total)}</small>
                    <div style={{ height: (90 * Number(x.total)) / max }} />
                    <small>
                      {date(x.month).split(" ").pop()} {x.month.slice(2, 4)}
                    </small>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
        <section>
          <div className="row">
            <h2>Upcoming</h2>
            <a href="/plan/">Planner ↗</a>
          </div>
          {d.upcoming.length > 0 && (
            <p className="muted">
              {m.pending_count > d.upcoming.length
                ? "Next " +
                  d.upcoming.length +
                  " of " +
                  m.pending_count +
                  " bills"
                : "Bills in due date order"}{" "}
              · Remaining balances
            </p>
          )}
          {!d.upcoming.length && <p>No upcoming bills.</p>}
          {d.upcoming.map((b) => (
            <Link key={b.id} className="timeline" to={"/bills/" + b.id}>
              <small>{date(b.due)}</small>
              <div className="row">
                {b.name}
                <strong>{money(b.balance)}</strong>
              </div>
            </Link>
          ))}
          <Link className="line" to="/bills?who=me&status=OPEN">
            Assigned to me{" "}
            <strong>{billCount(m.assigned_to_me_count)} open →</strong>
          </Link>
        </section>
      </div>
    </div>
  );
}
export function Bills() {
  const [params, set] = useSearchParams();
  const query = params.toString();
  const [filters, show] = useState(
    ["start", "end", "who"].some((k) => params.has(k)),
  );
  const { data, error } = useData<{
    rows: Bill[];
    count: number;
    pages: number;
  }>(base + "bills/?" + query);
  const page = Number(params.get("page") || 1);
  function update(k: string, v: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (v) next.set(k, v);
    else next.delete(k);
    set(next);
  }
  return (
    <div className="page">
      <h1>
        Household bills{" "}
        <small>
          {data && data.count + (data.count === 1 ? " result" : " results")}
        </small>
      </h1>
      <div className="tabs">
        {Object.entries({
          ALL: "All",
          OPEN: "Open",
          OVERDUE: "Overdue",
          PENDING: "Upcoming",
          PARTIALLY_PAID: "Part paid",
          PAID: "Paid",
        }).map(([k, v]) => (
          <button
            key={k}
            className={(params.get("status") || "ALL") === k ? "active" : ""}
            onClick={() => update("status", k)}
          >
            {v}
          </button>
        ))}
      </div>
      <p className="muted">
        {{
          OPEN: "Open bills include overdue and upcoming balances, even after a partial payment.",
          OVERDUE: "These bills still have a balance after their due date.",
          PENDING: "These balances are due today or later.",
          PARTIALLY_PAID: "Each balance shows what remains after payments.",
          PAID: "Amounts shown are the full bill totals.",
        }[(params.get("status") || "ALL").toUpperCase()] ||
          "Open bills show what’s left to pay. Paid bills show the full amount."}
      </p>
      <form
        key={query}
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          update("q", String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <input
          name="q"
          aria-label="Find bills"
          type="search"
          defaultValue={params.get("q") || ""}
          placeholder="Search bills…"
        />
        <button>Search</button>
        <button
          type="button"
          title="Filters"
          aria-expanded={filters}
          onClick={() => show(!filters)}
        >
          <SlidersHorizontal />
        </button>
        <select
          aria-label="Sort"
          value={params.get("sort") || "due"}
          onChange={(e) => update("sort", e.target.value)}
        >
          <option value="due">Due date</option>
          <option value="recent">Latest</option>
          <option value="balance">Largest balance</option>
          <option value="name">Provider</option>
        </select>
        {query && (
          <button type="button" onClick={() => set({})}>
            Reset
          </button>
        )}
      </form>
      {filters && (
        <div className="toolbar">
          <select
            aria-label="Assignee"
            value={params.get("who") || ""}
            onChange={(e) => update("who", e.target.value)}
          >
            <option value="">Everyone</option>
            <option value="me">Assigned to me</option>
            {app.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {["start", "end"].map((k) => (
            <label key={k}>
              {k === "start" ? "Due from" : "Due through"}
              <input
                type="date"
                value={params.get(k) || ""}
                onChange={(e) => update(k, e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
      {data ? (
        <>
          <Ledger rows={data.rows} back={"?" + query} />
          {data.pages > 1 && (
            <div className="row">
              <button
                disabled={page <= 1}
                onClick={() => update("page", String(page - 1))}
              >
                Previous
              </button>
              {page} / {data.pages}
              <button
                disabled={page >= data.pages}
                onClick={() => update("page", String(page + 1))}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        error?.message || "Loading bills…"
      )}
    </div>
  );
}

type Full = Bill & {
  reference: string;
  notes: string;
  documents: { id: number; file_name: string }[];
  tools: Tools;
  payments: Payment[];
};
export function Detail() {
  const { id } = useParams();
  const { data: b, error } = useData<Full>(base + "bills/" + id + "/");
  const modal = useRef<HTMLDialogElement>(null);
  const [key, newKey] = useState(() => crypto.randomUUID());
  const [message, notice] = useState("");
  const [busy, save] = useState(false);
  useEffect(() => {
    if (!b) return;
    if (location.hash.startsWith("#receipt-"))
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "center" });
    if (
      location.hash === "#record" &&
      Number(b.balance) > 0 &&
      !modal.current?.open
    )
      modal.current?.showModal();
  }, [b?.id]);
  if (!b) return <p>{error?.message || "Loading bill…"}</p>;
  const pct =
    Math.min(100, Math.round((Number(b.paid) / Number(b.amount)) * 100)) || 0;
  return (
    <div className="page">
      <Link to={"/bills" + location.search}>
        <ArrowLeft /> All bills
      </Link>
      <div className="row">
        <h1>{b.name}</h1>
        <a href={"/bills/" + id + "/edit/"}>Edit bill ↗</a>
      </div>
      <p className={b.due < app.today && Number(b.balance) > 0 ? "late" : ""}>
        {b.status === "PAID"
          ? "Paid · Due date"
          : b.due < app.today
            ? "Overdue"
            : "Due"}{" "}
        · {date(b.due)} {b.due.slice(0, 4)}
      </p>
      <div className="split">
        <section>
          <small>Remaining balance</small>
          <h1 className="amount">{money(b.balance, b.currency)}</h1>
          <progress value={pct} max="100" />
          <div className="row">
            {money(b.paid, b.currency)} paid of {money(b.amount, b.currency)}
            <small>{pct}% paid</small>
          </div>
          {Number(b.balance) > 0 && (
            <button
              className="primary"
              onClick={() => {
                notice("");
                modal.current?.showModal();
              }}
            >
              Record payment
            </button>
          )}
          {message && <p role="status">{message}</p>}
          <h2 className="trend">Payment history</h2>
          {!b.payments.length && <p>No payments recorded.</p>}
          {b.payments.map((p) => (
            <PaymentRow
              key={p.id}
              payment={p}
              id={b.id}
              owner={b.tools.owner}
            />
          ))}
          <BillTools tools={b.tools} id={b.id} due={b.due} />
        </section>
        <section>
          <h2>Bill details</h2>
          <div className="line">
            Category <strong>{b.category}</strong>
          </div>
          <div className="line">
            Assigned to <strong>{b.assigned}</strong>
          </div>
          {b.reference && <p>Reference · {b.reference}</p>}
          <p>{b.notes}</p>
          {b.documents.map((d) => (
            <a className="line" key={d.id} href={documentUrl(d.id)}>
              {d.file_name} ↗
            </a>
          ))}
        </section>
      </div>
      <dialog
        ref={modal}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form
          key={key}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            save(true);
            try {
              const r = await submit<{ saved: boolean }>(
                "bills/" + id + "/",
                e.currentTarget,
              );
              notice(r.message);
              if (r.saved) {
                modal.current?.close();
                newKey(crypto.randomUUID());
              }
            } catch (e) {
              notice(String(e));
            } finally {
              save(false);
            }
          }}
        >
          <div className="row">
            <h2>Record payment</h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => modal.current?.close()}
              aria-label="Close"
            >
              <X />
            </button>
          </div>
          <p>
            {b.name} · {money(b.balance)} remaining
          </p>
          <p className="muted">
            Enter what you already paid, in full or in part. HomePilot records
            the payment without moving money.
          </p>
          <input type="hidden" name="request_key" value={key} />
          <input type="hidden" name="action" value="record_payment" />
          <label>
            Amount (₹)
            <input
              required
              name="amount"
              type="number"
              min=".01"
              max={b.balance}
              step=".01"
              defaultValue={b.balance}
            />
          </label>
          <label>
            Date
            <input
              required
              name="payment_date"
              type="date"
              defaultValue={app.today}
              max={app.today}
            />
          </label>
          <label>
            Method
            <select name="payment_method">
              {app.methods.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reference
            <input name="transaction_reference" />
          </label>
          <label>
            Notes
            <input name="notes" />
          </label>
          <label>
            Receipt
            <input type="file" name="receipt_file" />
          </label>
          {message && <p role="alert">{message}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Record payment"}
          </button>
        </form>
      </dialog>
    </div>
  );
}
