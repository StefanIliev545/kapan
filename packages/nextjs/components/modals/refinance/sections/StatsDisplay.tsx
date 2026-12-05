import { memo } from "react";
import { useStatsState, type StatsState } from "../RefinanceContext";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export type StatsDisplayProps = { stats: StatsState };

export function RefinanceStats({ stats }: StatsDisplayProps) {
  if (stats === null) {
    return <p className="text-sm">Destination LTV and health factor are unavailable. Check the destination market’s borrowing limits before signing.</p>;
  }

  const { totalCollateralUsd, debtUsd } = stats;
  const ratio = totalCollateralUsd !== null && totalCollateralUsd > 0 && debtUsd !== null
    ? (debtUsd / totalCollateralUsd) * 100
    : null;

  return (
    <div className="space-y-3">
      <dl className="grid gap-3 text-center sm:grid-cols-3">
        <div>
          <dt className="text-base-content/70 text-xs">Collateral to move</dt>
          <dd className="font-medium">{totalCollateralUsd === null ? "Unavailable" : usd.format(totalCollateralUsd)}</dd>
        </div>
        <div>
          <dt className="text-base-content/70 text-xs">Debt to move</dt>
          <dd className="font-medium">{debtUsd === null ? "Unavailable" : usd.format(debtUsd)}</dd>
        </div>
        <div>
          <dt className="text-base-content/70 text-xs">Debt / collateral being moved</dt>
          <dd className="font-medium">{ratio === null || !Number.isFinite(ratio) ? "Unavailable" : `${ratio.toFixed(1)}%`}</dd>
        </div>
      </dl>
      <p className="text-base-content/70 text-sm">Destination health factor unavailable. These estimates cover the selected amounts.</p>
    </div>
  );
}

export const StatsDisplay = memo(function StatsDisplay() {
  const stats = useStatsState();
  return <RefinanceStats stats={stats} />;
});
