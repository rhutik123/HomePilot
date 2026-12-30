import { Post } from "./shared";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { UploadCloud, Check, ScanText } from "lucide-react";
import { app, base, documentUrl, submit, useData } from "./api";
type Draft = {
  id: number;
  name: string;
  status: string;
  canManage: boolean;
  warning: string;
  values: Record<string, string>;
};
export default function Upload() {
  const [params, set] = useSearchParams();
  const { data, error } = useData<{
    aiExtraction: boolean;
    categories: string[][];
    drafts: Draft[];
  }>(base + "drafts", 15000);
  const draft = data?.drafts.find(
    (d) => String(d.id) === (params.get("draft") || params.get("doc_id")),
  );
  const values = draft?.values || {};
  const [message, notice] = useState("");
  const [provider, setProvider] = useState("");
  const [busy, save] = useState(false);
  const manual = params.has("manual") || params.get("mode") === "manual";
  const review = manual || !!draft;
  const saved = params.get("saved");
  function go(next: Record<string, string>) {
    notice("");
    set(next);
  }
  if (!data)
    return <div className="page">{error?.message || "Loading bill form…"}</div>;
  if (saved)
    return (
      <div className="page narrow">
        <Check />
        <h1>Bill saved</h1>
        <div className="row">
          <Link to={"/bills/" + saved}>View bill →</Link>
          <button onClick={() => go({})}>Add another</button>
        </div>
      </div>
    );
  return (
    <div className={"page " + (draft ? "" : "narrow")}>
      <h1>{draft ? "Review bill" : "Add bill"}</h1>
      {!draft && (
        <div className="tabs">
          <button
            disabled={busy}
            className={!manual ? "active" : ""}
            onClick={() => go({})}
          >
            Upload
          </button>
          <button
            disabled={busy}
            className={manual ? "active" : ""}
            onClick={() => go({ manual: "1" })}
          >
            Enter manually
          </button>
        </div>
      )}
      <div className={draft ? "split review" : ""}>
        {draft && (
          <div>
            <div className="row">
              <a href={documentUrl(draft.id)} target="_blank" rel="noreferrer">
                {draft.name} ↗
              </a>
              <button disabled={busy} onClick={() => go({})}>
                Back
              </button>
            </div>
            {draft.name.toLowerCase().endsWith(".pdf") ? (
              <iframe title="Original bill" src={documentUrl(draft.id)} />
            ) : (
              <img src={documentUrl(draft.id)} alt="Original bill" />
            )}
          </div>
        )}
        <form
          key={draft?.id || String(manual)}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget;
            setProvider(String(new FormData(form).get("provider_name") || ""));
            save(true);
            notice("");
            try {
              const r = await submit<{ saved?: number; draft?: number }>(
                "upload/",
                form,
              );
              if (r.saved) go({ saved: String(r.saved) });
              else {
                if (!review) {
                  form.reset();
                  if (r.draft) go({ draft: String(r.draft) });
                }
                notice(
                  r.message.replace(
                    "Review the existing bill below or confirm a separate bill.",
                    "Check matching bills before confirming.",
                  ),
                );
              }
            } catch (e) {
              notice(String(e));
            } finally {
              save(false);
            }
          }}
        >
          <input
            type="hidden"
            name="action"
            value={
              draft ? "confirm_bill" : manual ? "manual_bill" : "upload_file"
            }
          />
          {!review && (
            <div className="scan-note">
              <ScanText aria-hidden="true" />
              <div>
                <strong>
                  {data.aiExtraction
                    ? "AI-assisted entry"
                    : "Automatic bill entry"}
                </strong>
                <p>
                  {data.aiExtraction
                    ? "Gemini AI reads the bill text to suggest the provider, amount and due date."
                    : "HomePilot uses local rules to suggest the provider, amount and due date. Gemini AI is optional and currently off."}{" "}
                  Review the details before saving.
                </p>
              </div>
            </div>
          )}
          {!review ? (
            <label
              className="drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const input = e.currentTarget.querySelector("input");
                if (input && !busy && e.dataTransfer.files.length)
                  input.files = e.dataTransfer.files;
              }}
            >
              <UploadCloud />
              <h2>Select or drop bill files</h2>
              <p>PDF or image · up to 10 MB each</p>
              <input
                type="file"
                required
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                name="bill_files"
              />
            </label>
          ) : (
            <>
              {draft && (
                <>
                  <h2>Check extracted details</h2>
                  <input type="hidden" name="doc_id" value={draft.id} />
                  <p>Compare the amount and due date with your document.</p>
                </>
              )}
              <label>
                Provider
                <input
                  name="provider_name"
                  required
                  maxLength={150}
                  defaultValue={values.provider_name || ""}
                />
              </label>
              <div className="fields">
                <label>
                  Amount (₹)
                  <input
                    name="amount"
                    type="number"
                    step=".01"
                    min=".01"
                    required
                    defaultValue={values.amount || ""}
                  />
                </label>
                <label>
                  Due date
                  <input
                    name="due_date"
                    type="date"
                    required
                    defaultValue={values.due_date || ""}
                  />
                </label>
                <label>
                  Category
                  <select
                    name="category"
                    defaultValue={values.category || "OTHER"}
                  >
                    {(data?.categories || []).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Assigned to
                  <select name="assigned_to">
                    <option value="">Unassigned</option>
                    {app.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Issue date
                  <input
                    name="issue_date"
                    type="date"
                    defaultValue={values.issue_date || ""}
                  />
                </label>
                <label>
                  Billing period
                  <input
                    name="billing_period"
                    placeholder="e.g. March 2026"
                    defaultValue={values.billing_period || ""}
                  />
                </label>
              </div>
              <label>
                Reference
                <input
                  name="reference_number"
                  defaultValue={values.reference_number || ""}
                />
              </label>
              <label>
                Notes
                <input name="notes" defaultValue={values.notes || ""} />
              </label>
              {values.currency && values.currency !== "INR" && (
                <p role="alert">
                  Check the currency. Only INR bills can be saved.
                </p>
              )}
              {message.includes("Possible duplicate") && (
                <>
                  <Link
                    to={"/bills?q=" + encodeURIComponent(provider)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Compare matching bills ↗
                  </Link>
                  <label>
                    <input type="checkbox" name="confirm_duplicate" required />{" "}
                    I verified this is a separate bill.
                  </label>
                </>
              )}
            </>
          )}
          {message && <p role="status">{message}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Processing…" : review ? "Save bill" : "Upload and review"}
          </button>
        </form>
      </div>
      {error?.message}
      {!review && !!data?.drafts.length && (
        <section className="trend">
          <h2>Awaiting review</h2>
          <p className="muted">
            Drafts stay out of your balance until you review and save them.
          </p>
          {data.drafts.map((d) => (
            <div className="record" key={d.id}>
              {d.warning && <p className="late">{d.warning}</p>}
              <button
                className="line"
                disabled={busy || d.status === "PENDING"}
                onClick={() => go({ draft: String(d.id) })}
              >
                {d.name}
                <small>
                  {d.status === "PENDING" ? "Processing…" : "Review →"}
                </small>
              </button>
              {d.canManage && (
                <div className="flow">
                  <Post url={"/bills/documents/" + d.id + "/retry/"}>
                    <button disabled={d.status === "PENDING"}>
                      Retry extraction
                    </button>
                  </Post>
                  <Post
                    url={"/bills/documents/" + d.id + "/delete/"}
                    confirm="Delete this draft document?"
                  >
                    <button className="late">Delete draft</button>
                  </Post>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
