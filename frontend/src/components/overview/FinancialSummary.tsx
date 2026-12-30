import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { money } from "../../api";
import { billCount, type OverviewSummary } from "./types";

type ActiveSegment = "overdue" | "upcoming" | null;

export function FinancialSummary({ metrics }: { metrics: OverviewSummary["metrics"] }) {
  const navigate = useNavigate();
  const [hovered, setHovered] = useState<ActiveSegment>(null);

  const openTotal = Math.max(0, Number(metrics.open_total) || 0);
  const overdueTotal = Math.max(0, Number(metrics.overdue_total) || 0);
  const pendingTotal = Math.max(0, Number(metrics.pending_total) || 0);
  const totalOpenBills = metrics.overdue_count + metrics.pending_count;

  const overduePct = openTotal > 0 ? (overdueTotal / openTotal) * 100 : 0;
  const upcomingPct = openTotal > 0 ? (pendingTotal / openTotal) * 100 : 0;

  const formatPct = (pct: number) =>
    pct === 0 ? "0%" : pct < 1 ? "<1%" : `${Math.round(pct)}%`;

  const tooltipLeft =
    hovered === "overdue"
      ? `${Math.min(82, Math.max(18, overduePct / 2))}%`
      : hovered === "upcoming"
        ? `${Math.min(82, Math.max(18, overduePct + upcomingPct / 2))}%`
        : "50%";

  return (
    <section
      className="hp-ov-card hp-ov-balance"
      aria-label="Outstanding balance summary"
    >
      <div>
        <Link className="hp-ov-balance-main" to="/bills?status=OPEN">
          <p className="hp-ov-eyebrow">Outstanding balance</p>
          <div className="hp-ov-hero-figure hp-tabular">
            {money(metrics.open_total)}
          </div>
          <p className="hp-ov-hero-meta">
            {totalOpenBills > 0
              ? `Total remaining across ${billCount(totalOpenBills)}`
              : "No open bills remaining"}
          </p>
        </Link>

        <div className="hp-ov-segment-wrap">
          {hovered && openTotal > 0 && (
            <div
              className="hp-ov-segment-tooltip"
              style={{ left: tooltipLeft }}
              role="tooltip"
            >
              <span
                className={`hp-ov-dot ${hovered === "overdue" ? "hp-ov-dot-overdue" : "hp-ov-dot-upcoming"}`}
              />
              <span>{hovered === "overdue" ? "Overdue" : "Upcoming"}</span>
              <strong>
                {money(hovered === "overdue" ? overdueTotal : pendingTotal)}
              </strong>
              <span className="hp-ov-metric-pct">
                ({formatPct(hovered === "overdue" ? overduePct : upcomingPct)})
              </span>
            </div>
          )}

          <div
            className="hp-ov-segment-track"
            role="img"
            aria-label={
              openTotal > 0
                ? `Balance breakdown: ${formatPct(overduePct)} overdue (${money(overdueTotal)}) and ${formatPct(upcomingPct)} upcoming (${money(pendingTotal)}).`
                : "No outstanding balance."
            }
          >
            {overdueTotal > 0 && (
              <button
                type="button"
                className="hp-ov-segment hp-ov-segment-overdue"
                style={{ width: `${overduePct}%` }}
                aria-label={`View overdue bills: ${money(overdueTotal)}, ${formatPct(overduePct)} of outstanding balance`}
                onMouseEnter={() => setHovered("overdue")}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered("overdue")}
                onBlur={() => setHovered(null)}
                onClick={() => navigate("/bills?status=OVERDUE")}
              />
            )}
            {pendingTotal > 0 && (
              <button
                type="button"
                className="hp-ov-segment hp-ov-segment-upcoming"
                style={{ width: `${upcomingPct}%` }}
                aria-label={`View upcoming bills: ${money(pendingTotal)}, ${formatPct(upcomingPct)} of outstanding balance`}
                onMouseEnter={() => setHovered("upcoming")}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered("upcoming")}
                onBlur={() => setHovered(null)}
                onClick={() => navigate("/bills?status=PENDING")}
              />
            )}
          </div>
        </div>
      </div>

      <div className="hp-ov-breakdown">
        <Link className="hp-ov-metric-link" to="/bills?status=OVERDUE">
          <div className="hp-ov-metric-label">
            <span className="hp-ov-dot hp-ov-dot-overdue" aria-hidden="true" />
            Overdue
          </div>
          <div className="hp-ov-metric-value-row">
            <span
              className={`hp-ov-metric-value${metrics.overdue_count > 0 ? " is-overdue" : ""}`}
            >
              {money(metrics.overdue_total)}
            </span>
            {openTotal > 0 && overdueTotal > 0 && (
              <span className="hp-ov-metric-pct">{formatPct(overduePct)}</span>
            )}
          </div>
          <p className="hp-ov-metric-desc">
            {billCount(metrics.overdue_count)} past their due date
          </p>
        </Link>

        <Link className="hp-ov-metric-link" to="/bills?status=PENDING">
          <div className="hp-ov-metric-label">
            <span className="hp-ov-dot hp-ov-dot-upcoming" aria-hidden="true" />
            Upcoming
          </div>
          <div className="hp-ov-metric-value-row">
            <span className="hp-ov-metric-value">
              {money(metrics.pending_total)}
            </span>
            {openTotal > 0 && pendingTotal > 0 && (
              <span className="hp-ov-metric-pct">{formatPct(upcomingPct)}</span>
            )}
          </div>
          <p className="hp-ov-metric-desc">
            {billCount(metrics.pending_count)} due today or later
          </p>
        </Link>
      </div>
    </section>
  );
}
