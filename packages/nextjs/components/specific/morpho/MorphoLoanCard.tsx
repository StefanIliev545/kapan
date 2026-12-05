import { useId, useState, type ReactNode } from "react";
import Image from "next/image";
import { ChevronDownIcon, ArrowUpRightIcon } from "@heroicons/react/20/solid";
import { formatCurrencyCompact } from "~~/utils/formatNumber";
import formatPercentage from "~~/utils/formatPercentage";
import type { NetYieldMetrics } from "~~/utils/netYield";
import { formatSignedPercent } from "../utils";
import { MorphoLoanBalance, type MorphoLoanAsset } from "./MorphoLoanBalance";
import { MorphoPairName } from "./MorphoPairName";
import styles from "./MorphoLoanCard.module.css";

type Props = {
  collateral: MorphoLoanAsset & { icon: string };
  debt: MorphoLoanAsset & { icon: string };
  collateralRateKnown: boolean;
  currentLtv: number | null;
  liquidationLtv: number;
  metrics: NetYieldMetrics;
  marketUrl?: string | null;
  manage: ReactNode;
  automation?: ReactNode;
};

export function MorphoLoanCard({
  collateral, debt, collateralRateKnown, currentLtv, liquidationLtv, metrics, marketUrl, manage, automation,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const pair = `${collateral.name}/${debt.name}`;
  const hasPrices = collateral.tokenPrice > 0n && debt.tokenPrice > 0n;
  const hasCollateralRate = collateralRateKnown && Number.isFinite(collateral.currentRate);
  const hasDebtRate = Number.isFinite(debt.currentRate);
  const hasYield = hasPrices && hasCollateralRate && hasDebtRate;
  const nearLiquidation = currentLtv !== null && currentLtv >= liquidationLtv * 0.9;

  return (
    <div role="group" aria-label={`${pair} loan position`} className={styles.card}>
      <div className={styles.body}>
        <header className={styles.header}>
          <div className={styles.identity}>
            <span className={styles.logos} aria-hidden="true">
              {[collateral, debt].map((asset, i) => (
                <Image key={i} src={asset.icon} alt="" width={28} height={28}
                  onError={e => { if (!e.currentTarget.src.endsWith("/logos/default.svg")) e.currentTarget.src = "/logos/default.svg"; }}
                />
              ))}
            </span>
            <MorphoPairName collateral={collateral.name} debt={debt.name} />
          </div>
          {manage}
        </header>

        <div className={styles.metrics}>
          <MorphoLoanBalance side="Collateral" position={collateral} />
          <MorphoLoanBalance side="Debt" position={debt} />
          <dl className={styles.riskSummary}>
            <div>
              <dt title="Current Morpho oracle loan-to-value">Loan-to-value</dt>
              <dd className={nearLiquidation ? styles.risk : undefined}>
                {currentLtv === null ? "Unavailable" : `${formatPercentage(currentLtv, 1, false)}%`}
              </dd>
            </div>
            <div>
              <dt>Liquidation threshold</dt>
              <dd>{Number(liquidationLtv.toFixed(2))}%</dd>
            </div>
          </dl>
        </div>

        <div className={styles.tools}>
          <button type="button" aria-expanded={expanded} aria-controls={detailsId}
            onClick={() => setExpanded(open => !open)} className={styles.tool}>
            Loan details <ChevronDownIcon aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
          </button>
          {automation}
        </div>
        <div id={detailsId} hidden={!expanded} className={styles.detailPanel}>
          <dl className={styles.details}>
            {[
              ["Collateral APY", hasCollateralRate ? `${formatPercentage(collateral.currentRate, 2, false)}%` : "Unavailable"],
              ["Borrow APY", hasDebtRate ? `${formatPercentage(debt.currentRate, 2, false)}%` : "Unavailable"],
              ["Net value", hasPrices ? formatCurrencyCompact(metrics.netBalance) : "Unavailable"],
              ["Net APY", hasYield && metrics.netApyPercent !== null ? formatSignedPercent(metrics.netApyPercent) : "Unavailable"],
              ["Est. net (30d)", hasYield ? formatCurrencyCompact(metrics.netYield30d) : "Unavailable"],
              ["Annualized at current rates", hasYield ? formatCurrencyCompact(metrics.netAnnualYield) : "Unavailable"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {marketUrl && (
            <a href={marketUrl} target="_blank" rel="noopener noreferrer" aria-label={`View ${pair} on Morpho`} className={`${styles.tool} mt-2 w-fit`}>
              View market on Morpho <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
