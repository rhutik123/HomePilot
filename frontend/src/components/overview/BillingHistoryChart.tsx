import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { app, money } from "../../api";
import { compactInr } from "./types";

type Point = { month: string; total: string };

const CHART_W = 760;
const CHART_H = 220;
const PAD_LEFT = 56;
const PAD_RIGHT = 16;
const PAD_TOP = 18;
const PAD_BOTTOM = 30;
const PLOT_W = CHART_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = CHART_H - PAD_TOP - PAD_BOTTOM;

function formatMonthShort(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("en-GB", {
    month: "short",
  });
}

function formatMonthLong(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
}

function isCurrentMonth(iso: string, todayIso: string) {
  return iso.slice(0, 7) === todayIso.slice(0, 7);
}

/** Choose a clean ceiling value for Y-axis ticks. */
function niceMax(rawMax: number): number {
  if (rawMax <= 0) return 1000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  if (normalized <= 1.2) return 1.2 * magnitude;
  if (normalized <= 1.5) return 1.5 * magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 2.5) return 2.5 * magnitude;
  if (normalized <= 3) return 3 * magnitude;
  if (normalized <= 4) return 4 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  if (normalized <= 6) return 6 * magnitude;
  if (normalized <= 8) return 8 * magnitude;
  return 10 * magnitude;
}

export function BillingHistoryChart({ history }: { history: Point[] }) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const values = history.map((x) => Math.max(0, Number(x.total) || 0));
  const rawMax = Math.max(...values, 0);
  const yMax = niceMax(rawMax);
  const totalSum = values.reduce((acc, v) => acc + v, 0);
  const ticks = [0, 0.33, 0.66, 1].map((t) => Math.round(yMax * t));

  const slotW = history.length > 0 ? PLOT_W / history.length : PLOT_W;
  const barW = Math.min(64, Math.max(22, slotW * 0.46));

  const activePoint = activeIdx !== null ? history[activeIdx] : null;
  const activeLeftPct =
    activeIdx !== null
      ? Math.min(
          90,
          Math.max(
            10,
            ((PAD_LEFT + slotW * activeIdx + slotW / 2) / CHART_W) * 100,
          ),
        )
      : 50;

  return (
    <section className="hp-ov-card" aria-label="Billing history chart">
      <div className="hp-ov-card-head">
        <div>
          <h2 className="hp-ov-card-title">Billing history</h2>
          <p className="hp-ov-card-subtitle">
            Full bill amounts grouped by due month, including paid bills. The
            current month only includes bills due through today.
          </p>
        </div>
        <a className="hp-ov-card-link" href="/insights/">
          <span>View insights</span>
          <ArrowUpRight aria-hidden="true" />
        </a>
      </div>

      {history.length === 0 ? (
        <div className="hp-ov-chart-empty">
          No historical billing data yet. Bills due on or before today will
          appear here by month.
        </div>
      ) : (
        <div className="hp-ov-chart-wrap">
          <div className="hp-ov-chart-meta">
            <div className="hp-ov-chart-total">
              <strong>{money(totalSum)}</strong>
              <span>
                across {history.length}{" "}
                {history.length === 1 ? "month" : "months"}
              </span>
            </div>

            <div className="hp-ov-chart-legend" aria-hidden="true">
              <span className="hp-ov-chart-legend-item">
                <span
                  className="hp-ov-legend-swatch"
                  style={{ background: "var(--chart-bar)" }}
                />
                Past months
              </span>
              <span className="hp-ov-chart-legend-item">
                <span
                  className="hp-ov-legend-swatch"
                  style={{ background: "var(--chart-bar-current)" }}
                />
                Latest month
              </span>
            </div>
          </div>

          <div
            className="hp-ov-chart-svg-wrap"
            onMouseLeave={() => setActiveIdx(null)}
          >
            {activePoint && (
              <div
                className="hp-ov-chart-tooltip"
                style={{ left: `${activeLeftPct}%` }}
                role="status"
              >
                <span className="hp-ov-chart-tooltip-label">
                  {formatMonthLong(activePoint.month)}
                </span>
                <span className="hp-ov-chart-tooltip-value">
                  {money(activePoint.total)}
                </span>
                {isCurrentMonth(activePoint.month, app.today) && (
                  <span className="hp-ov-chart-tooltip-note">
                    Bills due through today
                  </span>
                )}
              </div>
            )}

            <svg
              className="hp-ov-chart-svg"
              viewBox={`0 0 ${CHART_W} ${CHART_H}`}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label={`Monthly billing history across ${history.length} months totaling ${money(totalSum)}.`}
            >
              {/* Horizontal grid lines & Y-axis labels */}
              {ticks.map((tick) => {
                const y = PAD_TOP + PLOT_H - (tick / yMax) * PLOT_H;
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_LEFT}
                      x2={CHART_W - PAD_RIGHT}
                      y1={y}
                      y2={y}
                      stroke="var(--chart-grid)"
                      strokeWidth="1"
                    />
                    <text
                      x={PAD_LEFT - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11.5"
                      fill="var(--chart-axis)"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {compactInr(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {history.map((point, i) => {
                const val = values[i];
                const rawH = (val / yMax) * PLOT_H;
                const barH = val > 0 ? Math.max(4, rawH) : 0;
                const cx = PAD_LEFT + slotW * i + slotW / 2;
                const x = cx - barW / 2;
                const y = PAD_TOP + PLOT_H - barH;
                const isLatest = i === history.length - 1;
                const isActive = activeIdx === i;
                const r = Math.min(6, barH / 2);

                // Rounded top corners only
                const pathD =
                  barH > 0
                    ? `M ${x},${y + barH} L ${x},${y + r} Q ${x},${y} ${x + r},${y} L ${x + barW - r},${y} Q ${x + barW},${y} ${x + barW},${y + r} L ${x + barW},${y + barH} Z`
                    : "";

                const fill = isLatest
                  ? "var(--chart-bar-current)"
                  : isActive
                    ? "var(--chart-bar-hover)"
                    : "var(--chart-bar)";

                return (
                  <g
                    key={point.month}
                    className="hp-ov-chart-group"
                    onMouseEnter={() => setActiveIdx(i)}
                  >
                    <rect
                      className="hp-ov-chart-hit"
                      x={PAD_LEFT + slotW * i}
                      y={PAD_TOP}
                      width={slotW}
                      height={PLOT_H + PAD_BOTTOM}
                      tabIndex={0}
                      role="button"
                      aria-label={`${formatMonthLong(point.month)}: ${money(point.total)}${isCurrentMonth(point.month, app.today) ? " (bills due through today)" : ""}`}
                      onFocus={() => setActiveIdx(i)}
                      onBlur={() => setActiveIdx(null)}
                      onClick={() =>
                        setActiveIdx((prev) => (prev === i ? null : i))
                      }
                    />
                    {barH > 0 && (
                      <path className="hp-ov-chart-bar" d={pathD} fill={fill} />
                    )}
                    <text
                      x={cx}
                      y={CHART_H - 8}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight={isLatest || isActive ? 560 : 450}
                      fill={
                        isLatest || isActive
                          ? "var(--text-primary)"
                          : "var(--chart-axis)"
                      }
                    >
                      {formatMonthShort(point.month)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Screen-reader accessible tabular fallback */}
          <table className="hp-sr-only">
            <caption>Monthly billing totals</caption>
            <thead>
              <tr>
                <th>Month</th>
                <th>Total billed</th>
              </tr>
            </thead>
            <tbody>
              {history.map((p) => (
                <tr key={p.month}>
                  <td>{formatMonthLong(p.month)}</td>
                  <td>{money(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
