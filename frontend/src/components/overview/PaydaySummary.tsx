import { ArrowUpRight } from "lucide-react";
import { date, money } from "../../api";

export function PaydaySummary({
  payday,
  before,
  openTotal,
}: {
  payday: string;
  before: string;
  openTotal: string;
}) {
  const beforeNum = Math.max(0, Number(before) || 0);
  const openNum = Math.max(0, Number(openTotal) || 0);
  const sharePct =
    openNum > 0 ? Math.min(100, Math.round((beforeNum / openNum) * 100)) : 0;

  return (
    <section className="hp-ov-card hp-ov-payday" aria-label="Due before payday">
      <div className="hp-ov-payday-body">
        <p className="hp-ov-eyebrow">Before payday</p>
        <div className="hp-ov-payday-figure hp-tabular">{money(before)}</div>
        <p className="hp-ov-payday-meta">
          {beforeNum > 0
            ? `Due before ${date(payday)}`
            : `Nothing due before ${date(payday)}`}
        </p>
        <p className="hp-ov-payday-note">
          Includes overdue amounts — part of your outstanding balance.
        </p>

        {openNum > 0 && (
          <div className="hp-ov-payday-share">
            <div className="hp-ov-share-row">
              <span>Share of open balance</span>
              <strong>{sharePct}%</strong>
            </div>
            <div
              className="hp-ov-share-track"
              role="progressbar"
              aria-valuenow={sharePct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${sharePct}% of outstanding balance is due before payday`}
            >
              <div
                className="hp-ov-share-fill"
                style={{ width: `${sharePct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <a className="hp-ov-payday-footer" href="/plan/">
        <span>Open planner</span>
        <ArrowUpRight aria-hidden="true" />
      </a>
    </section>
  );
}
