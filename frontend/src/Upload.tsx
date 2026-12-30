import { Post } from "./shared";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ScanText,
  UploadCloud,
} from "lucide-react";
import { app, base, documentUrl, submit, useData } from "./api";

type Draft = {
  id: number;
  name: string;
  status: string;
  canManage: boolean;
  warning: string;
  values: Record<string, string>;
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileExt(name: string): string {
  const parts = name.split(".");
  return parts.length > 1 ? parts.pop()!.slice(0, 4).toUpperCase() : "FILE";
}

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
  const [dragging, setDragging] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const manual = params.has("manual") || params.get("mode") === "manual";
  const review = manual || !!draft;
  const saved = params.get("saved");

  function go(next: Record<string, string>) {
    notice("");
    setSelectedFiles([]);
    set(next);
  }

  if (!data) {
    return (
      <div className="hp-page hp-page-narrow">
        <div className="hp-card hp-card-pad">
          {error ? (
            <div className="hp-alert-box" role="alert">
              {error.message}
            </div>
          ) : (
            <span className="hp-skel" style={{ width: 200, height: 24 }} />
          )}
        </div>
      </div>
    );
  }

  if (saved) {
    return (
      <div className="hp-page hp-page-narrow">
        <section className="hp-card hp-empty" style={{ padding: "48px 24px" }}>
          <span className="hp-ov-empty-icon" aria-hidden="true">
            <CheckCircle2 />
          </span>
          <h1 className="hp-page-title" style={{ marginTop: 6 }}>
            Bill saved
          </h1>
          <p>Your bill has been recorded in your household ledger.</p>
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <Link className="hp-btn hp-btn-accent" to={"/bills/" + saved}>
              View bill
            </Link>
            <button type="button" className="hp-btn" onClick={() => go({})}>
              Add another
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={`hp-page${draft ? "" : " hp-page-narrow"}`}>
      {draft && (
        <button
          type="button"
          className="hp-back-link"
          style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }}
          disabled={busy}
          onClick={() => go({})}
        >
          <ArrowLeft /> Back to upload
        </button>
      )}

      <div className="hp-page-head">
        <div>
          <h1 className="hp-page-title">{draft ? "Review bill" : "Add bill"}</h1>
          <p className="hp-page-subtitle">
            {draft
              ? "Compare the extracted fields against the original document before saving."
              : "Upload a bill document for automatic extraction, or enter details manually."}
          </p>
        </div>
      </div>

      {!draft && (
        <div className="hp-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!manual}
            disabled={busy}
            className={`hp-tab${!manual ? " active" : ""}`}
            onClick={() => go({})}
          >
            Upload document
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={manual}
            disabled={busy}
            className={`hp-tab${manual ? " active" : ""}`}
            onClick={() => go({ manual: "1" })}
          >
            Enter manually
          </button>
        </div>
      )}

      <div className={draft ? "hp-review-grid" : ""}>
        {draft && (
          <div className="hp-card hp-preview-frame">
            <div
              className="hp-card-head"
              style={{
                padding: "12px 16px",
                borderBottom: "1px solid var(--border-subtle)",
                alignItems: "center",
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 540,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {draft.name}
              </span>
              <a
                className="hp-btn hp-btn-sm"
                href={documentUrl(draft.id)}
                target="_blank"
                rel="noreferrer"
              >
                <span>Open</span>
                <ArrowUpRight aria-hidden="true" />
              </a>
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
          className="hp-card hp-card-pad"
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
                  setSelectedFiles([]);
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

          {!review ? (
            <>
              <label
                className={`hp-dropzone${dragging ? " is-dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const input = e.currentTarget.querySelector("input");
                  if (input && !busy && e.dataTransfer.files.length) {
                    input.files = e.dataTransfer.files;
                    setSelectedFiles(Array.from(e.dataTransfer.files));
                  }
                }}
              >
                <span className="hp-dropzone-icon" aria-hidden="true">
                  <UploadCloud />
                </span>
                <h2>Drop your bill document here</h2>
                <p>PDF, PNG, JPG or WebP · up to 10 MB each</p>
                <input
                  type="file"
                  required
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  name="bill_files"
                  style={{ marginTop: 10 }}
                  onChange={(e) =>
                    setSelectedFiles(Array.from(e.currentTarget.files || []))
                  }
                />
              </label>

              {selectedFiles.length > 0 && (
                <div className="hp-file-list" aria-label="Selected files">
                  {selectedFiles.map((f, idx) => (
                    <div className="hp-file-item" key={idx}>
                      <span className="hp-file-ext">{fileExt(f.name)}</span>
                      <span className="hp-file-name">{f.name}</span>
                      <span className="hp-file-size">
                        {formatFileSize(f.size)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="hp-ai-banner">
                <span className="hp-ai-banner-icon" aria-hidden="true">
                  <ScanText />
                </span>
                <div>
                  <strong>
                    {data.aiExtraction
                      ? "AI-assisted extraction active"
                      : "Automatic bill extraction"}
                  </strong>
                  <p>
                    {data.aiExtraction
                      ? "Gemini AI reads the bill text to suggest the provider, amount and due date."
                      : "HomePilot uses local rules to suggest the provider, amount and due date. Gemini AI is optional and currently off."}{" "}
                    Review the details before saving.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {draft && (
                <div style={{ marginBottom: 16 }}>
                  <h2 className="hp-card-title">Extracted details</h2>
                  <p className="hp-card-desc">
                    Compare the amount and due date with your document.
                  </p>
                  <input type="hidden" name="doc_id" value={draft.id} />
                </div>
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
                <div className="hp-alert-box" role="alert">
                  Check the currency. Only INR bills can be saved.
                </div>
              )}

              {message.includes("Possible duplicate") && (
                <div className="hp-warning-box">
                  <Link
                    to={"/bills?q=" + encodeURIComponent(provider)}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      color: "var(--accent)",
                      fontWeight: 540,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      marginBottom: 8,
                    }}
                  >
                    Compare matching bills <ArrowUpRight style={{ width: 14, height: 14 }} />
                  </Link>
                  <label style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" name="confirm_duplicate" required />
                    <span>I verified this is a separate bill.</span>
                  </label>
                </div>
              )}
            </>
          )}

          {message && (
            <div
              className={
                message.includes("Possible duplicate")
                  ? "hp-warning-box"
                  : "hp-dialog-note"
              }
              role="status"
            >
              {message}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
            <button
              type="submit"
              className="hp-btn hp-btn-accent"
              disabled={busy}
            >
              {busy
                ? review
                  ? "Saving…"
                  : "Reading your bill…"
                : review
                  ? "Save bill"
                  : "Upload and review"}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="hp-alert-box" role="alert">
          {error.message}
        </div>
      )}

      {!review && !!data?.drafts.length && (
        <section className="hp-card" style={{ overflow: "hidden" }}>
          <div className="hp-card-head">
            <div>
              <h2 className="hp-card-title">Awaiting review</h2>
              <p className="hp-card-desc">
                Drafts stay out of your household balance until you review and save them.
              </p>
            </div>
          </div>
          <div>
            {data.drafts.map((d) => (
              <div
                key={d.id}
                style={{
                  padding: "14px 24px",
                  borderTop: "1px solid var(--border-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                {d.warning && (
                  <div className="hp-warning-box" style={{ margin: 0 }}>
                    {d.warning}
                  </div>
                )}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <button
                    type="button"
                    className="hp-btn hp-btn-ghost"
                    style={{ padding: "0 6px", marginLeft: -6 }}
                    disabled={busy || d.status === "PENDING"}
                    onClick={() => go({ draft: String(d.id) })}
                  >
                    <span className="hp-file-ext">{fileExt(d.name)}</span>
                    <span style={{ fontWeight: 540, color: "var(--text-primary)" }}>
                      {d.name}
                    </span>
                    <span
                      className={`hp-badge ${
                        d.status === "PENDING"
                          ? "hp-badge-partial"
                          : "hp-badge-upcoming"
                      }`}
                    >
                      {d.status === "PENDING" ? "Processing…" : "Review →"}
                    </span>
                  </button>

                  {d.canManage && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <Post url={"/bills/documents/" + d.id + "/retry/"}>
                        <button
                          className="hp-btn hp-btn-sm"
                          disabled={d.status === "PENDING"}
                        >
                          Retry extraction
                        </button>
                      </Post>
                      <Post
                        url={"/bills/documents/" + d.id + "/delete/"}
                        confirm="Delete this draft document?"
                      >
                        <button className="hp-btn hp-btn-sm hp-btn-danger">
                          Delete draft
                        </button>
                      </Post>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
