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
    <details id={"receipt-" + p.id} open={location.hash === "#receipt-" + p.id}>
      <summary>
        {p.by} · {p.method} · {money(p.amount)}
        <small>
          {p.date} · {p.status}
        </small>
      </summary>
      <p>
        Original {money(p.original)} · {p.reference} {p.notes}
      </p>
      {p.adjustments.map((a, i) => (
        <p key={i}>
          {money(a.amount)} · {a.reason}
        </p>
      ))}
      {p.receipt ? (
        <a href={"/payments/" + p.id + "/receipt/"}>Download receipt ↓</a>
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
          <button>Attach receipt</button>
        </Post>
      )}
      {owner && !p.void && (
        <details>
          <summary>Adjust or reverse payment</summary>
          <p>
            Enter the difference. For example, -100 reduces the recorded payment
            by ₹100. Reversing removes the full payment from the paid total.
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
            <button>Adjust</button>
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
            <button className="late">Reverse payment</button>
          </Post>
        </details>
      )}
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
    <section className="trend tools">
      <h2>Bill management</h2>
      <details>
        <summary>Split & reimbursements</summary>
        <p>
          Custom shares must add up to the full bill. Reimbursements change who
          owes whom, while the provider balance stays the same.
        </p>
        {t.shares.map((s, i) => (
          <div className="line" key={i}>
            {s.name} · {money(s.share)}
            <b>
              {s.credit ? "Is owed" : "Owes"} {money(s.net)}
            </b>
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
            <button name="action" value="split">
              Save split
            </button>
            <button name="action" value="clear">
              Clear split
            </button>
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
            <button>Record reimbursement</button>
          </Post>
        )}
        {t.transfers.map((r, i) => (
          <p key={i}>
            {r.sender} → {r.recipient} · {money(r.amount)}
          </p>
        ))}
      </details>
      {!!t.reminders.length && (
        <details>
          <summary>My reminders</summary>
          {t.reminders.map((r) => (
            <Post url={url} key={r.id} values={{ action: "snooze", id: r.id }}>
              <label>
                Move {r.remind_at} to
                <input type="date" max={due} name="until" required />
              </label>
              <button>Snooze</button>
            </Post>
          ))}
        </details>
      )}
      {!!t.drafts.length && (
        <details>
          <summary>Link an existing draft</summary>
          {t.drafts.map((d) => (
            <Post key={d.id} url={url} values={{ action: "link", doc: d.id }}>
              {d.file_name}
              <button>Link document</button>
            </Post>
          ))}
        </details>
      )}
      {!!t.schedules.length && (
        <details>
          <summary>Match recurring schedule</summary>
          <p>
            Use this bill for the next occurrence and move the schedule forward
            one cycle.
          </p>
          {t.schedules.map((s) => (
            <Post
              key={s.id}
              url={url}
              values={{ action: "match", schedule: s.id, due: s.next_due_date }}
              confirm="Link this bill and advance the schedule?"
            >
              {s.provider_name} · {s.next_due_date} · {money(s.expected_amount)}
              <button>Link and advance</button>
            </Post>
          ))}
        </details>
      )}
      <details>
        <summary>Bill history</summary>
        <Events items={t.events} />
      </details>
    </section>
  );
}
