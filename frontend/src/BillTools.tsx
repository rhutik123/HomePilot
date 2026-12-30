import { app, money } from "./api";
import { Events, type EventRow } from "./Records";
import { Post, People } from "./shared";

export type Tools = {
  owner: boolean;
  shares: { name: string; share: string; net: string; credit: boolean }[];
  transfers: { sender: string; recipient: string; amount: string }[];
  drafts: { id: number; file_name: string }[];
  schedules: {
    id: number;
    provider_name: string;
    expected_amount: string;
    next_due_date: string;
  }[];
  reminders: { id: number; remind_at: string }[];
  events: EventRow[];
};

export type Payment = {
  id: number;
  amount: string;
  method: string;
  by: string;
  date: string;
  status: string;
  receipt: boolean;
  void: boolean;
  original: string;
  reference: string;
  notes: string;
  adjustments: { amount: string; reason: string }[];
};

export function PaymentRow({
  payment: p,
  id,
  owner,
}: {
  payment: Payment;
  id: number;
  owner: boolean;
}) {
  const bill = "/bills/" + id + "/";
  return (
    <details
      id={"receipt-" + p.id}
      className="hp-disclosure"
      open={location.hash === "#receipt-" + p.id}
    >
      <summary>
        <div>
          <span style={{ fontWeight: 560 }}>{p.by}</span>
          <span style={{ color: "var(--text-muted)", fontWeight: 420 }}>
            {" "}
            · {p.method} · {p.date}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            className={`hp-badge ${p.void ? "hp-badge-overdue" : "hp-badge-paid"}`}
          >
            {p.status}
          </span>
          <strong className="hp-tabular" style={{ fontSize: 14 }}>
            {money(p.amount)}
          </strong>
        </div>
      </summary>
      <div className="hp-disclosure-body">
        <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--text-secondary)" }}>
          Original {money(p.original)}
          {p.reference ? ` · Ref ${p.reference}` : ""}
          {p.notes ? ` · ${p.notes}` : ""}
        </p>
        {p.adjustments.map((a, i) => (
          <p
            key={i}
            style={{
              margin: "4px 0",
              fontSize: 13,
              color: "var(--warning)",
            }}
          >
            Adjustment: {money(a.amount)} · {a.reason}
          </p>
        ))}
        <div style={{ marginTop: 12 }}>
          {p.receipt ? (
            <a
              className="hp-btn hp-btn-sm"
              href={"/payments/" + p.id + "/receipt/"}
            >
              Download receipt ↓
            </a>
          ) : (
            <Post
              files
              url={bill + "tools/"}
              values={{ action: "receipt", payment: p.id }}
            >
              <label>
                Receipt
                <input
                  required
                  type="file"
                  name="file"
                  accept=".jpg,.jpeg,.png,.pdf,.webp"
                />
              </label>
              <button className="hp-btn hp-btn-sm">Attach receipt</button>
            </Post>
          )}
        </div>
        {owner && !p.void && (
          <details className="hp-disclosure" style={{ marginTop: 14 }}>
            <summary style={{ padding: "10px 12px", fontSize: 13 }}>
              Adjust or reverse payment
            </summary>
            <div className="hp-disclosure-body" style={{ padding: "12px" }}>
              <p className="hp-dialog-note">
                Enter the difference to apply to the payment. For example,
                -100 reduces the recorded amount by ₹100. Reversing removes the
                full payment from the paid total.
              </p>
              <Post
                url={bill}
                values={{ action: "adjust_payment", payment_id: p.id }}
                confirm="Apply this adjustment to the payment?"
              >
                <label>
                  Adjustment (₹)
                  <input required type="number" step=".01" name="amount" />
                </label>
                <label>
                  Reason
                  <input required name="reason" />
                </label>
                <button className="hp-btn hp-btn-sm">Adjust</button>
              </Post>
              <Post
                url={bill}
                values={{ action: "void_payment", payment_id: p.id }}
                confirm="Reverse this payment and restore the balance?"
              >
                <label>
                  Reason
                  <input name="reason" required />
                </label>
                <button className="hp-btn hp-btn-sm hp-btn-danger">
                  Reverse payment
                </button>
              </Post>
            </div>
          </details>
        )}
      </div>
    </details>
  );
}

export function BillTools({
  tools: t,
  id,
  due,
}: {
  tools: Tools;
  id: number;
  due: string;
}) {
  const url = "/bills/" + id + "/tools/";
  return (
    <section className="hp-card tools" style={{ overflow: "hidden" }}>
      <div className="hp-card-head">
        <div>
          <h2 className="hp-card-title">Bill management</h2>
          <p className="hp-card-desc">
            Splits, reimbursements, reminders, linked documents and audit history.
          </p>
        </div>
      </div>

      <details className="hp-disclosure">
        <summary>Split & reimbursements</summary>
        <div className="hp-disclosure-body">
          <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
            Custom shares must add up to the full bill. Reimbursements change
            who owes whom, while the provider balance stays the same.
          </p>
          {t.shares.map((s, i) => (
            <div className="line" key={i}>
              <span>
                {s.name} · {money(s.share)}
              </span>
              <strong>
                {s.credit ? "Is owed" : "Owes"} {money(s.net)}
              </strong>
            </div>
          ))}
          {!t.transfers.length && (
            <Post url={url} style="stack">
              <label>
                Method
                <select name="mode">
                  <option value="equal">Equal shares</option>
                  <option value="custom">Custom amounts</option>
                </select>
              </label>
              {app.members.map((m) => (
                <div key={m.id} className="row">
                  <label>
                    <input
                      type="checkbox"
                      name="people"
                      value={m.id}
                      defaultChecked
                    />
                    {m.name}
                  </label>
                  <input
                    name={"share_" + m.id}
                    aria-label={m.name + " share"}
                    type="number"
                    step=".01"
                    min="0"
                    placeholder="Custom ₹"
                  />
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button className="hp-btn hp-btn-accent" name="action" value="split">
                  Save split
                </button>
                <button className="hp-btn" name="action" value="clear">
                  Clear split
                </button>
              </div>
            </Post>
          )}
          {!!t.shares.length && (
            <Post url={url} values={{ action: "reimburse" }}>
              <label>
                From
                <select name="sender">
                  <People />
                </select>
              </label>
              <label>
                To
                <select name="recipient">
                  <People />
                </select>
              </label>
              <label>
                Amount
                <input
                  name="amount"
                  required
                  type="number"
                  min=".01"
                  step=".01"
                />
              </label>
              <button className="hp-btn">Record reimbursement</button>
            </Post>
          )}
          {t.transfers.map((r, i) => (
            <p key={i} style={{ margin: "6px 0", fontSize: 13 }}>
              {r.sender} → {r.recipient} · {money(r.amount)}
            </p>
          ))}
        </div>
      </details>

      {!!t.reminders.length && (
        <details className="hp-disclosure">
          <summary>My reminders</summary>
          <div className="hp-disclosure-body">
            {t.reminders.map((r) => (
              <Post url={url} key={r.id} values={{ action: "snooze", id: r.id }}>
                <label>
                  Move {r.remind_at} to
                  <input type="date" max={due} name="until" required />
                </label>
                <button className="hp-btn hp-btn-sm">Snooze</button>
              </Post>
            ))}
          </div>
        </details>
      )}

      {!!t.drafts.length && (
        <details className="hp-disclosure">
          <summary>Link an existing draft</summary>
          <div className="hp-disclosure-body">
            {t.drafts.map((d) => (
              <Post key={d.id} url={url} values={{ action: "link", doc: d.id }}>
                <span>{d.file_name}</span>
                <button className="hp-btn hp-btn-sm">Link document</button>
              </Post>
            ))}
          </div>
        </details>
      )}

      {!!t.schedules.length && (
        <details className="hp-disclosure">
          <summary>Match recurring schedule</summary>
          <div className="hp-disclosure-body">
            <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--text-secondary)" }}>
              Use this bill for the next occurrence and move the schedule forward
              one cycle.
            </p>
            {t.schedules.map((s) => (
              <Post
                key={s.id}
                url={url}
                values={{
                  action: "match",
                  schedule: s.id,
                  due: s.next_due_date,
                }}
                confirm="Link this bill and advance the schedule?"
              >
                <span>
                  {s.provider_name} · {s.next_due_date} ·{" "}
                  {money(s.expected_amount)}
                </span>
                <button className="hp-btn hp-btn-sm">Link and advance</button>
              </Post>
            ))}
          </div>
        </details>
      )}

      <details className="hp-disclosure">
        <summary>Bill history</summary>
        <div className="hp-disclosure-body">
          <Events items={t.events} />
        </div>
      </details>
    </section>
  );
}
