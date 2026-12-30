import { useState } from "react";
import { app, documentUrl, money } from "./api";
import {
  Post,
  Options,
  People,
  data,
  screen,
  params,
  stamp,
  Pager,
  type Page,
  Empty,
} from "./shared";

export function SearchPage() {
  const d = data as {
    combined: string | null;
    matches: string[][];
    homes: { id: number; name: string; balance: string }[];
  };
  return (
    <>
      <h1>Search</h1>
      <small>
        Search the current household by provider, reference, filename or member
        name.
      </small>
      <form className="flow">
        <input
          type="search"
          name="q"
          aria-label="Search"
          defaultValue={params.get("q") || ""}
          placeholder="Bill, document, member or page"
          autoFocus
        />
        <button className="primary">Search</button>
        <a href="?scope=all">Balances across households</a>
      </form>
      {d.combined != null ? (
        <>
          <h2>{money(d.combined)} outstanding across households</h2>
          <small>Select a household to switch to its Overview.</small>
          {d.homes.map((h) => (
            <a
              className="line"
              key={h.id}
              href={"/dashboard/?household=" + h.id}
            >
              {h.name}
              <strong>{money(h.balance || 0)}</strong>
            </a>
          ))}
        </>
      ) : d.matches.length ? (
        d.matches.map(([name, url], i) => (
          <a className="line" key={i} href={url}>
            {name}
            <span>→</span>
          </a>
        ))
      ) : (
        <Empty>No matches. Try a provider or reference.</Empty>
      )}
    </>
  );
}
type DocumentBill = {
  id: number;
  provider_name: string;
  amount: string;
  docs: { id: number; file_name: string }[];
  payments: {
    id: number;
    payment_date: string;
    by: string;
    net_amount: string;
    receipt: boolean;
  }[];
};
export function Library() {
  const d = data as Page & { bills: DocumentBill[] };
  return (
    <>
      <div className="row">
        <h1>Documents & receipts</h1>
        <a href="/bills/upload/">Review drafts →</a>
      </div>
      <form className="flow">
        <label>
          Find a record
          <input
            name="q"
            defaultValue={params.get("q") || ""}
            placeholder="Provider, file, ID or payer"
          />
        </label>
        <label>
          Due or paid on
          <input
            type="date"
            name="date"
            defaultValue={params.get("date") || ""}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="missing"
            defaultChecked={params.has("missing")}
          />
          Missing receipt
        </label>
        <button className="primary">Search</button>
        <a href="/library/">Clear</a>
      </form>
      {!d.count && <Empty>No matching documents.</Empty>}
      {d.bills.map((b) => (
        <section key={b.id} className="record">
          <div className="row">
            <a href={"/bills/" + b.id + "/"}>
              {b.provider_name} · #{b.id}
            </a>
            <strong>Bill total {money(b.amount)}</strong>
          </div>
          {b.docs.length ? (
            b.docs.map((f) => (
              <a
                key={f.id}
                className="line"
                href={documentUrl(f.id)}
                target="_blank"
                rel="noreferrer"
              >
                {f.file_name} ↗
              </a>
            ))
          ) : (
            <small>No original document</small>
          )}
          {b.payments.map((p) => (
            <div key={p.id} className="line">
              <span>
                {p.payment_date} · {p.by} · Net paid {money(p.net_amount)}
              </span>
              <a
                href={
                  p.receipt
                    ? "/payments/" + p.id + "/receipt/"
                    : "/bills/" + b.id + "/#receipt-" + p.id
                }
              >
                {p.receipt ? "Download receipt" : "Attach receipt"}
              </a>
            </div>
          ))}
        </section>
      ))}
      <Pager {...d} />
    </>
  );
}
export type EventRow = {
  id: number;
  description: string;
  actor: string;
  date?: string;
  created_at: string;
  operation: string;
  changes?: Record<string, unknown[]>;
  action: string;
  entity_type: string;
  entity_id: number;
};
export function Events({ items }: { items: EventRow[] }) {
  return items.length ? (
    items.map((e, i) => (
      <div className="record" key={i}>
        <strong>{e.description || e.action}</strong>
        <small>
          {stamp(e.date || e.created_at)} · {e.actor}{" "}
          {e.entity_type && " · " + e.entity_type + " #" + e.entity_id}{" "}
          {e.operation && " · Ref " + e.operation}
        </small>
        {e.changes && (
          <details>
            <summary>Changes · Before → After</summary>
            {Object.entries(e.changes).map(([k, v]) => (
              <p key={k}>
                {k} · {Array.isArray(v) ? v.join(" → ") : String(v)}
              </p>
            ))}
          </details>
        )}
      </div>
    ))
  ) : (
    <Empty>No events found.</Empty>
  );
}
export function Activity() {
  const d = data as Page & {
    events: EventRow[];
    actions: string[][];
    types: string[];
  };
  return (
    <>
      <h1>Activity</h1>
      <small>
        See who changed a record and when. Matching reference codes group
        related changes.
      </small>
      <form className="flow">
        <label>
          Action
          <select name="action" defaultValue={params.get("action") || ""}>
            <option value="">All actions</option>
            <Options items={d.actions} />
          </select>
        </label>
        <label>
          Member
          <select name="actor" defaultValue={params.get("actor") || ""}>
            <option value="">Everyone</option>
            <People />
          </select>
        </label>
        <label>
          Record
          <select
            name="entity_type"
            defaultValue={params.get("entity_type") || ""}
          >
            <option value="">All records</option>
            {d.types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <Dates />
        <button className="primary">Apply</button>
        <a href="/audit/">Clear</a>
      </form>
      <Events items={d.events} />
      <Pager {...d} />
    </>
  );
}
export function Dates() {
  return (
    <>
      {["from", "to"].map((k) => (
        <label key={k}>
          {k === "from" ? "From" : "Until"}
          <input
            name={"date_" + k}
            type="date"
            defaultValue={params.get("date_" + k) || ""}
          />
        </label>
      ))}
    </>
  );
}

export function Notifications() {
  const d = data as Page & {
    unread: number;
    items: {
      id: number;
      title: string;
      message: string;
      bill_id: number;
      is_read: boolean;
      created_at: string;
    }[];
  };
  return (
    <>
      <h1>Notifications</h1>
      <div className="sectionlinks">
        {[
          ["/notifications/", "Inbox"],
          ["/notifications/preferences/", "Preferences"],
          ["/notifications/deliveries/", "Delivery history"],
        ].map(([url, title]) => (
          <a
            href={url}
            key={url}
            aria-current={location.pathname === url ? "page" : undefined}
          >
            {title}
          </a>
        ))}
      </div>
      {screen === "notification-preferences" ? (
        <Preferences />
      ) : screen === "notification-deliveries" ? (
        <>
          <small>
            Open a delivery to see the recipient, attempt number and any error.
          </small>
          <Deliveries />
        </>
      ) : (
        <>
          <div className="row">
            <a
              href={params.has("filter") ? "/notifications/" : "?filter=unread"}
            >
              {params.has("filter")
                ? "Show all"
                : "Show unread (" + d.unread + ")"}
            </a>
            {d.unread > 0 && (
              <Post url="/notifications/mark-all-read/">
                <button>Mark all as read</button>
              </Post>
            )}
          </div>
          {!d.count && <Empty>You’re all caught up.</Empty>}
          {d.items.map((n) => (
            <section
              className="record"
              key={n.id}
              style={{
                borderLeft: n.is_read
                  ? "1px solid var(--border)"
                  : "3px solid var(--accent)",
              }}
            >
              <div className="row" style={{ margin: "0 0 6px" }}>
                <a
                  href={"/bills/" + n.bill_id + "/"}
                  style={{ fontWeight: n.is_read ? 500 : 600 }}
                >
                  {n.title}
                </a>
                {!n.is_read && (
                  <Post url={"/notifications/" + n.id + "/read/"}>
                    <button className="hp-btn hp-btn-sm">Mark as read</button>
                  </Post>
                )}
              </div>
              <p style={{ margin: "0 0 6px", fontSize: 13.5 }}>{n.message}</p>
              <small>{stamp(n.created_at)}</small>
            </section>
          ))}
          <Pager {...d} />
        </>
      )}
    </>
  );
}
function Preferences() {
  const prefs = data as Record<string, boolean | string>;
  const [whatsapp, set] = useState(!!prefs.whatsapp_enabled);
  const check = (key: string, label: string) => (
    <label key={key}>
      <input type="checkbox" name={key} defaultChecked={!!prefs[key]} />
      {label}
    </label>
  );
  return (
    <Post style="stack">
      <h2>Delivery channels</h2>
      <small>Each member chooses their own channels.</small>
      {check("email_enabled", "Email")}
      {check("in_app_enabled", "In HomePilot")}
      <label>
        <input
          type="checkbox"
          name="whatsapp_enabled"
          checked={whatsapp}
          onChange={(e) => set(e.target.checked)}
        />
        WhatsApp
      </label>
      <label>
        Phone with country code
        <input
          type="tel"
          name="whatsapp_phone_number"
          defaultValue={String(prefs.whatsapp_phone_number || "")}
          required={whatsapp}
        />
      </label>
      <h2>Reminder timing</h2>
      <small>Select any combination of days.</small>
      {[7, 3, 1].map((n) =>
        check(
          "remind_" + n + "_day" + (n === 1 ? "" : "s") + "_before",
          n + (n === 1 ? " day before" : " days before"),
        ),
      )}
      {check("remind_on_due_date", "On the due date")}
      <button className="primary">Save preferences</button>
    </Post>
  );
}
function Deliveries() {
  const d = data as {
    items: {
      id: number;
      provider: string;
      bill_id: number;
      channel: string;
      status: string;
      created_at: string;
      recipient_address: string;
      attempt_number: number;
      provider_response_id: string;
      error_message: string;
      subject: string;
    }[];
  };
  return d.items.length ? (
    d.items.map((i) => (
      <details key={i.id}>
        <summary>
          {i.provider} · {i.channel} · {i.status} · {stamp(i.created_at)}
        </summary>
        <a href={"/bills/" + i.bill_id + "/"}>{i.subject}</a>
        <p>
          {i.recipient_address} · Attempt {i.attempt_number} ·{" "}
          {i.provider_response_id}
        </p>
        <p className="late">{i.error_message}</p>
      </details>
    ))
  ) : (
    <Empty>No deliveries recorded yet.</Empty>
  );
}
