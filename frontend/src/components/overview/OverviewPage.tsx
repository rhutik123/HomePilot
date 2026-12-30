import { app, base, useData } from "../../api";
import { FinancialSummary } from "./FinancialSummary";
import { PaydaySummary } from "./PaydaySummary";
import { OverdueBills } from "./OverdueBills";
import { UpcomingTimeline } from "./UpcomingTimeline";
import { BillingHistoryChart } from "./BillingHistoryChart";
import {
  DashboardEmptyState,
  DashboardError,
  DashboardSkeleton,
} from "./DashboardStates";
import type { OverviewSummary } from "./types";

export function OverviewPage() {
  const { data, error, isLoading, refetch } = useData<OverviewSummary>(
    base + "overview",
  );

  if (isLoading && !data) return <DashboardSkeleton />;
  if (error && !data) {
    return (
      <DashboardError
        message={error.message}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  if (!data) return <DashboardSkeleton />;

  const householdName =
    app.homes.find((h) => h.id === app.home)?.name || "Household";
  const formattedDate = new Date(app.today + "T12:00:00").toLocaleDateString(
    "en-GB",
    { dateStyle: "full" },
  );

  const m = data.metrics;
  const hasAnyActivity =
    m.overdue_count > 0 ||
    m.pending_count > 0 ||
    (m.paid_count || 0) > 0 ||
    data.history.length > 0;

  return (
    <div className="hp-ov">
      <div className="hp-ov-heading">
        <h1 className="hp-ov-title">{householdName}</h1>
        <time className="hp-ov-date" dateTime={app.today}>
          {formattedDate}
        </time>
      </div>

      {!hasAnyActivity ? (
        <DashboardEmptyState />
      ) : (
        <>
          <div className="hp-ov-hero">
            <FinancialSummary metrics={m} />
            <PaydaySummary
              payday={data.payday}
              before={data.before}
              openTotal={m.open_total}
            />
          </div>

          <div className="hp-ov-grid">
            <OverdueBills
              bills={data.overdue}
              overdueCount={m.overdue_count}
            />
            <UpcomingTimeline
              bills={data.upcoming}
              pendingCount={m.pending_count}
              assignedToMeCount={m.assigned_to_me_count}
            />
          </div>

          <BillingHistoryChart history={data.history} />
        </>
      )}
    </div>
  );
}
