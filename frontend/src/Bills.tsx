import { BillTools, PaymentRow, type Tools, type Payment } from "./BillTools";
import { useRef, useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Search,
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
import { CategoryIcon } from "./components/ui/CategoryIcon";

function StatusBadges({ bill: b }: { bill: Bill }) {
  const paid = b.status === "PAID";
  const partial = b.status === "PARTIALLY_PAID";
  const late = !paid && b.due < app.today;
  const dueToday = !paid && b.due === app.today;
  return (
    <span className="hp-badge-row">
      {paid ? (
        <span className="hp-badge hp-badge-paid">Paid</span>
      ) : (
        <>
          {late && <span className="hp-badge hp-badge-overdue">Overdue</span>}
          {dueToday && (
            <span className="hp-badge hp-badge-partial">Due today</span>
          )}
          {partial && (
            <span className="hp-badge hp-badge-partial">Part paid</span>
          )}
          {!late && !dueToday && !partial && (
            <span className="hp-badge hp-badge-upcoming">Upcoming</span>
          )}
        </>
      )}
    </span>
  );
}

function Ledger({ rows, back = "" }: { rows: Bill[]; back?: string }) {
  useEffect(() => {
    if (location.hash.startsWith("#bill-"))
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "center" });
  }, [rows]);

  if (!rows.length) {
    return (
      <div className="hp-empty">
        <strong>No bills match this view</strong>
        <p>Try clearing your filters or add a new household bill.</p>
        <Link className="hp-btn hp-btn-accent" to="/bills/upload/">
          <Plus />
          <span>Add bill</span>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="hp-ledger-head" aria-hidden="true">
        <span>Provider</span>
        <span>Assigned to</span>
        <span>Due date</span>
        <span>Status</span>
        <span>Amount</span>
        <span />
      </div>
      <div role="list">
        {rows.map((b) => {
          const paid = b.status === "PAID";
          const late = !paid && b.due < app.today;
          return (
            <Link
              key={b.id}
              id={"bill-" + b.id}
              role="listitem"
              className="hp-ledger-row"
              to={"/bills/" + b.id + back}
            >
              <div className="hp-ledger-provider">
                <CategoryIcon category={b.category} />
                <div className="hp-ledger-name-wrap">
                  <span className="hp-ledger-name">{b.name}</span>
                  <span className="hp-ledger-sub">{b.category}</span>
                </div>
              </div>
              <span className="hp-ledger-assignee">{b.assigned}</span>
              <span className={`hp-ledger-due${late ? " is-late" : ""}`}>
                {date(b.due)}
              </span>
              <div className="hp-ledger-status">
                <StatusBadges bill={b} />
              </div>
              <strong className="hp-ledger-amount">
                {money(paid ? b.amount : b.balance, b.currency)}
              </strong>
              <ChevronRight className="hp-ledger-chevron" aria-hidden="true" />
            </Link>
          );
        })}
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
  const { data, error, isLoading } = useData<{
    rows: Bill[];
    count: number;
    pages: number;
  }>(base + "bills/?" + query);
  const page = Number(params.get("page") || 1);
  const currentStatus = (params.get("status") || "ALL").toUpperCase();

  function update(k: string, v: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (v) next.set(k, v);
    else next.delete(k);
    set(next);
  }

  const statusExplanation: Record<string, string> = {
    OPEN: "Open bills include overdue and upcoming balances, even after a partial payment.",
    OVERDUE: "These bills still have a remaining balance past their due date.",
    PENDING: "These remaining balances are due today or later.",
    PARTIALLY_PAID: "Each amount shows the remaining balance after recorded payments.",
    PAID: "Amounts shown are the full bill totals.",
  };

  return (
    <div className="hp-page">
      <div className="hp-page-head">
        <div>
          <h1 className="hp-page-title">Household bills</h1>
          <p className="hp-page-subtitle">
            {statusExplanation[currentStatus] ||
              "Open bills show what is left to pay. Paid bills show the full amount."}
          </p>
        </div>
        <Link className="hp-btn hp-btn-accent" to="/bills/upload/">
          <Plus />
          <span>Add bill</span>
        </Link>
      </div>

      <div className="hp-tabs" role="tablist" aria-label="Filter bills by status">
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
            role="tab"
            type="button"
            aria-selected={currentStatus === k}
            className={`hp-tab${currentStatus === k ? " active" : ""}`}
            onClick={() => update("status", k)}
          >
            {v}
          </button>
        ))}
      </div>

      <div className="hp-card" style={{ overflow: "hidden" }}>
        <div
          style={{
            padding: "14px 20px",
            borderBottom: "1px solid var(--border-subtle)",
          }}
        >
          <form
            key={query}
            className="hp-toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              update(
                "q",
                String(new FormData(e.currentTarget).get("q") || "").trim(),
              );
            }}
          >
            <div className="hp-toolbar-search">
              <Search aria-hidden="true" />
              <input
                name="q"
                aria-label="Find bills"
                type="search"
                defaultValue={params.get("q") || ""}
                placeholder="Search bills by provider or reference…"
              />
            </div>
            <button type="submit" className="hp-btn">
              Search
            </button>
            <button
              type="button"
              className="hp-btn"
              title="Filters"
              aria-expanded={filters}
              onClick={() => show(!filters)}
            >
              <SlidersHorizontal />
              <span>Filters</span>
            </button>
            <select
              aria-label="Sort"
              value={params.get("sort") || "due"}
              onChange={(e) => update("sort", e.target.value)}
            >
              <option value="due">Sort: Due date</option>
              <option value="recent">Sort: Latest</option>
              <option value="balance">Sort: Largest balance</option>
              <option value="name">Sort: Provider</option>
            </select>
            {query && (
              <button
                type="button"
                className="hp-btn hp-btn-ghost"
                onClick={() => set({})}
              >
                Reset
              </button>
            )}
          </form>
        </div>

        {filters && (
          <div className="hp-filter-panel">
            <label>
              Assigned to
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
            </label>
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

        {isLoading && !data ? (
          <div style={{ padding: "20px" }}>
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "14px 0",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <span className="hp-skel" style={{ width: 200, height: 18 }} />
                <span className="hp-skel" style={{ width: 84, height: 18 }} />
              </div>
            ))}
          </div>
        ) : data ? (
          <>
            <Ledger rows={data.rows} back={"?" + query} />
            <div className="hp-ledger-footer">
              <span>
                {data.count} {data.count === 1 ? "result" : "results"}
                {data.pages > 1 ? ` · Page ${page} of ${data.pages}` : ""}
              </span>
              {data.pages > 1 && (
                <div className="hp-pager-btns">
                  <button
                    type="button"
                    className="hp-btn hp-btn-sm"
                    disabled={page <= 1}
                    onClick={() => update("page", String(page - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="hp-btn hp-btn-sm"
                    disabled={page >= data.pages}
                    onClick={() => update("page", String(page + 1))}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="hp-alert-box" style={{ margin: 20 }} role="alert">
            {error?.message || "Unable to load bills."}
          </div>
        )}
      </div>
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

  if (!b) {
    return (
      <div className="hp-page">
        {error ? (
          <div className="hp-card hp-card-pad">
            <div className="hp-alert-box" role="alert">
              {error.message}
            </div>
            <Link className="hp-back-link" to="/bills">
              <ArrowLeft /> All bills
            </Link>
          </div>
        ) : (
          <div className="hp-card hp-card-pad">
            <span className="hp-skel" style={{ width: 220, height: 28 }} />
            <span
              className="hp-skel"
              style={{ width: 160, height: 16, marginTop: 10 }}
            />
          </div>
        )}
      </div>
    );
  }

  const pct =
    Math.min(100, Math.round((Number(b.paid) / Number(b.amount)) * 100)) || 0;
  const late = b.status !== "PAID" && b.due < app.today && Number(b.balance) > 0;

  return (
    <div className="hp-page">
      <Link className="hp-back-link" to={"/bills" + location.search}>
        <ArrowLeft /> All bills
      </Link>

      <div className="hp-page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <CategoryIcon category={b.category} />
          <div>
            <h1 className="hp-page-title">{b.name}</h1>
            <p
              className="hp-page-subtitle"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span>{b.category}</span>
              <span aria-hidden="true">·</span>
              <span className={late ? "late" : ""}>
                {b.status === "PAID"
                  ? "Paid"
                  : late
                    ? "Overdue"
                    : "Due"}{" "}
                {date(b.due)} {b.due.slice(0, 4)}
              </span>
              <StatusBadges bill={b} />
            </p>
          </div>
        </div>
        <a className="hp-btn" href={"/bills/" + id + "/edit/"}>
          <span>Edit bill</span>
          <ArrowUpRight aria-hidden="true" />
        </a>
      </div>

      {message && (
        <div className="hp-card hp-card-pad" role="status" style={{ padding: "12px 16px" }}>
          {message}
        </div>
      )}

      <div className="hp-detail-grid">
        <div className="hp-detail-main">
          <section className="hp-card hp-balance-hero">
            <p className="hp-ov-eyebrow">Remaining balance</p>
            <div className="hp-balance-hero-num hp-tabular">
              {money(b.balance, b.currency)}
            </div>
            <div
              className="hp-progress-track"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`hp-progress-fill${pct >= 100 ? "" : " is-accent"}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="hp-progress-meta">
              <span>
                {money(b.paid, b.currency)} paid of {money(b.amount, b.currency)}
              </span>
              <strong className="hp-tabular">{pct}% paid</strong>
            </div>
            {Number(b.balance) > 0 && (
              <button
                type="button"
                className="hp-btn hp-btn-accent"
                onClick={() => {
                  notice("");
                  modal.current?.showModal();
                }}
              >
                Record payment
              </button>
            )}
          </section>

          <section className="hp-card" style={{ overflow: "hidden" }}>
            <div className="hp-card-head">
              <div>
                <h2 className="hp-card-title">Payment history</h2>
                <p className="hp-card-desc">
                  Recorded payments, receipts, adjustments and reversals for this bill.
                </p>
              </div>
            </div>
            {!b.payments.length ? (
              <div className="hp-empty" style={{ padding: "24px 20px" }}>
                <strong>No payments recorded</strong>
                <p>When you record a full or partial payment, it will appear here.</p>
              </div>
            ) : (
              b.payments.map((p) => (
                <PaymentRow
                  key={p.id}
                  payment={p}
                  id={b.id}
                  owner={b.tools.owner}
                />
              ))
            )}
          </section>

          <BillTools tools={b.tools} id={b.id} due={b.due} />
        </div>

        <aside className="hp-card" style={{ overflow: "hidden" }}>
          <div className="hp-card-head">
            <h2 className="hp-card-title">Bill details</h2>
          </div>
          <dl className="hp-meta-list" style={{ margin: 0 }}>
            <div className="hp-meta-row">
              <dt>Category</dt>
              <dd>{b.category}</dd>
            </div>
            <div className="hp-meta-row">
              <dt>Assigned to</dt>
              <dd>{b.assigned}</dd>
            </div>
            <div className="hp-meta-row">
              <dt>Due date</dt>
              <dd>
                {date(b.due)} {b.due.slice(0, 4)}
              </dd>
            </div>
            <div className="hp-meta-row">
              <dt>Original amount</dt>
              <dd className="hp-tabular">{money(b.amount, b.currency)}</dd>
            </div>
            {b.reference && (
              <div className="hp-meta-row">
                <dt>Reference</dt>
                <dd className="hp-mono">{b.reference}</dd>
              </div>
            )}
            {b.notes && (
              <div className="hp-meta-row" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                <dt>Notes</dt>
                <dd style={{ textAlign: "left", marginTop: 4, fontWeight: 420 }}>
                  {b.notes}
                </dd>
              </div>
            )}
          </dl>
          {b.documents.length > 0 && (
            <div style={{ borderTop: "1px solid var(--border-subtle)" }}>
              {b.documents.map((d) => (
                <a
                  key={d.id}
                  href={documentUrl(d.id)}
                  className="hp-meta-row"
                  style={{
                    color: "var(--accent)",
                    textDecoration: "none",
                    borderTop: 0,
                  }}
                >
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {d.file_name}
                  </span>
                  <ArrowUpRight
                    style={{ width: 14, height: 14, flexShrink: 0 }}
                  />
                </a>
              ))}
            </div>
          )}
        </aside>
      </div>

      <dialog
        ref={modal}
        className="hp-dialog"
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
          <div className="hp-dialog-head">
            <div>
              <h2 className="hp-dialog-title">Record payment</h2>
              <p className="hp-dialog-sub">
                {b.name} · {money(b.balance, b.currency)} remaining
              </p>
            </div>
            <button
              type="button"
              className="hp-icon-btn"
              disabled={busy}
              onClick={() => modal.current?.close()}
              aria-label="Close"
            >
              <X />
            </button>
          </div>

          <div className="hp-dialog-body">
            <p className="hp-dialog-note">
              Record a payment you have already made, in full or in part.
              HomePilot does not transfer money.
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
            <div className="fields">
              <label>
                Payment date
                <input
                  required
                  name="payment_date"
                  type="date"
                  defaultValue={app.today}
                  max={app.today}
                />
              </label>
              <label>
                Payment method
                <select name="payment_method">
                  {app.methods.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Transaction reference
              <input
                name="transaction_reference"
                placeholder="Optional reference number"
              />
            </label>
            <label>
              Notes
              <input name="notes" placeholder="Optional note" />
            </label>
            <label>
              Receipt
              <input type="file" name="receipt_file" />
            </label>
            {message && (
              <div className="hp-alert-box" role="alert">
                {message}
              </div>
            )}
          </div>

          <div className="hp-dialog-foot">
            <button
              type="button"
              className="hp-btn"
              disabled={busy}
              onClick={() => modal.current?.close()}
            >
              Cancel
            </button>
            <button type="submit" className="hp-btn hp-btn-accent" disabled={busy}>
              {busy ? "Saving…" : "Record payment"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
