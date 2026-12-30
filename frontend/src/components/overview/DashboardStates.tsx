import { Link } from "react-router-dom";
import { AlertCircle, Plus, ReceiptText } from "lucide-react";

export function DashboardSkeleton() {
  return (
    <div className="hp-ov" aria-busy="true" aria-label="Loading overview">
      <div className="hp-ov-heading">
        <span className="hp-skel" style={{ width: 220, height: 30 }} />
        <span className="hp-skel" style={{ width: 170, height: 18 }} />
      </div>

      <div className="hp-ov-hero">
        <div className="hp-ov-card hp-ov-balance">
          <div>
            <span className="hp-skel" style={{ width: 130, height: 14 }} />
            <span
              className="hp-skel"
              style={{ width: 210, height: 46, marginTop: 10 }}
            />
            <span
              className="hp-skel"
              style={{ width: 180, height: 15, marginTop: 10 }}
            />
            <span
              className="hp-skel"
              style={{ width: "100%", height: 10, marginTop: 28, borderRadius: 999 }}
            />
          </div>
          <div className="hp-ov-breakdown" style={{ marginTop: 20 }}>
            <div>
              <span className="hp-skel" style={{ width: 80, height: 14 }} />
              <span
                className="hp-skel"
                style={{ width: 120, height: 28, marginTop: 8 }}
              />
              <span
                className="hp-skel"
                style={{ width: 150, height: 13, marginTop: 6 }}
              />
            </div>
            <div>
              <span className="hp-skel" style={{ width: 80, height: 14 }} />
              <span
                className="hp-skel"
                style={{ width: 120, height: 28, marginTop: 8 }}
              />
              <span
                className="hp-skel"
                style={{ width: 150, height: 13, marginTop: 6 }}
              />
            </div>
          </div>
        </div>

        <div className="hp-ov-card hp-ov-payday">
          <div className="hp-ov-payday-body">
            <span className="hp-skel" style={{ width: 100, height: 14 }} />
            <span
              className="hp-skel"
              style={{ width: 140, height: 34, marginTop: 10 }}
            />
            <span
              className="hp-skel"
              style={{ width: 160, height: 14, marginTop: 12 }}
            />
            <span
              className="hp-skel"
              style={{ width: "100%", height: 12, marginTop: 6 }}
            />
          </div>
          <div className="hp-ov-payday-footer">
            <span className="hp-skel" style={{ width: 96, height: 16 }} />
          </div>
        </div>
      </div>

      <div className="hp-ov-grid">
        <div className="hp-ov-card">
          <div className="hp-ov-card-head">
            <span className="hp-skel" style={{ width: 140, height: 20 }} />
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "14px 24px",
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <span className="hp-skel" style={{ width: 180, height: 18 }} />
              <span className="hp-skel" style={{ width: 72, height: 18 }} />
            </div>
          ))}
        </div>
        <div className="hp-ov-card">
          <div className="hp-ov-card-head">
            <span className="hp-skel" style={{ width: 130, height: 20 }} />
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "12px 24px",
              }}
            >
              <span className="hp-skel" style={{ width: 140, height: 16 }} />
              <span className="hp-skel" style={{ width: 64, height: 16 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DashboardError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="hp-ov">
      <div className="hp-ov-card hp-ov-error" role="alert">
        <span className="hp-ov-error-icon" aria-hidden="true">
          <AlertCircle />
        </span>
        <h2>Unable to load overview</h2>
        <p>{message || "We could not retrieve your household summary right now."}</p>
        <button type="button" className="hp-ov-retry-btn" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}

export function DashboardEmptyState() {
  return (
    <section className="hp-ov-card hp-ov-onboarding">
      <span className="hp-ov-onboarding-icon" aria-hidden="true">
        <ReceiptText />
      </span>
      <h2>Start tracking your household bills</h2>
      <p>
        Add your first bill or upload a document to see outstanding balances,
        upcoming due dates and monthly spending history.
      </p>
      <Link className="hp-btn-primary" to="/bills/upload/" style={{ marginLeft: 0 }}>
        <Plus />
        <span>Add bill</span>
      </Link>
    </section>
  );
}
