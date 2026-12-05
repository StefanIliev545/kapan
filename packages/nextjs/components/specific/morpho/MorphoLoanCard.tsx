import { type ReactNode, useId, useState } from "react";
import Image from "next/image";
import { formatSignedPercent } from "../utils";
import { type MorphoLoanAsset, MorphoLoanBalance, showTokenFallback } from "./MorphoLoanBalance";
import styles from "./MorphoLoanCard.module.css";
import { MorphoPairName } from "./MorphoPairName";
import { ArrowUpRightIcon, ChevronDownIcon, EllipsisHorizontalIcon } from "@heroicons/react/20/solid";
import { formatCurrencyCompact } from "~~/utils/formatNumber";
import formatPercentage from "~~/utils/formatPercentage";
import type { NetYieldMetrics } from "~~/utils/netYield";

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
  automationActive?: boolean;
  actionStrip?: ReactNode;
};

function sign(value: number | null) {
  if (!value) return undefined;
  return value > 0 ? "positive" : "negative";
}

export function MorphoLoanCard({
  collateral,
  debt,
  collateralRateKnown,
  currentLtv,
  liquidationLtv,
  metrics,
  marketUrl,
  manage,
  automation,
  automationActive,
  actionStrip,
}: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [folded, setFolded] = useState(false);
  const detailsId = useId();
  const legsId = useId();
  const pair = `${collateral.name}/${debt.name}`;
  const hasPrices = collateral.tokenPrice > 0n && debt.tokenPrice > 0n;
  const hasCollateralRate = collateralRateKnown && Number.isFinite(collateral.currentRate);
  const hasDebtRate = Number.isFinite(debt.currentRate);
  const hasYield = hasPrices && hasCollateralRate && hasDebtRate;
  const net = hasPrices ? metrics.netBalance : null;
  const netApy = hasYield ? metrics.netApyPercent : null;
  const forecast = hasYield ? metrics.netYield30d : null;
  const nearLiquidation = currentLtv !== null && currentLtv >= liquidationLtv * 0.9;
  const collateralRate = hasCollateralRate ? `${formatPercentage(collateral.currentRate, 2, false)}%` : "Unavailable";
  const debtRate = hasDebtRate ? `${formatPercentage(debt.currentRate, 2, false)}%` : "Unavailable";

  const toggleFold = () => {
    setFolded(!folded);
    setDetailsOpen(false);
  };
  const toggleDetails = () => setDetailsOpen(!detailsOpen);

  return (
    <div role="group" aria-label={`${pair} loan position`} className={styles.card}>
      <div className={styles.ledger} data-details-open={detailsOpen} data-folded={folded}>
        <header className={styles.header}>
          <span className={styles.logos} aria-hidden="true">
            {[collateral, debt].map((asset, index) => (
              <Image key={index} src={asset.icon} alt="" width={24} height={24} onError={showTokenFallback} />
            ))}
          </span>
          <MorphoPairName collateral={collateral.name} debt={debt.name} />
          {manage}
        </header>

        <dl className={styles.performance}>
          <div>
            <dt>Net value</dt>
            <dd data-sign={sign(net)}>{net === null ? "Unavailable" : formatCurrencyCompact(net)}</dd>
          </div>
          <div>
            <dt>Net APY</dt>
            <dd data-sign={sign(netApy)}>{netApy === null ? "Unavailable" : formatSignedPercent(netApy)}</dd>
          </div>
        </dl>
        <dl className={styles.risk}>
          <div>
            <dt>
              <abbr title="Loan-to-value">LTV</abbr>
            </dt>
            <dd data-risk={nearLiquidation}>
              {currentLtv === null ? "Unavailable" : `${formatPercentage(currentLtv, 1, false)}%`}
            </dd>
          </div>
          <div title="Liquidation threshold">
            <dt>
              <span className="sr-only">Liquidation threshold</span>
              <span aria-hidden="true" className={styles.riskSlash}>
                /
              </span>
              <span aria-hidden="true" className={styles.riskLimitLabel}>
                Liquidation at
              </span>
            </dt>
            <dd>{Number(liquidationLtv.toFixed(2))}%</dd>
          </div>
        </dl>
        <dl className={styles.forecast}>
          <div>
            <dt>Est. net (30d)</dt>
            <dd data-sign={sign(forecast)}>{forecast === null ? "Unavailable" : formatCurrencyCompact(forecast)}</dd>
          </div>
        </dl>
        <button
          type="button"
          className={styles.fold}
          onClick={toggleFold}
          aria-expanded={!folded}
          aria-label={`${folded ? "Expand" : "Collapse"} ${pair} position`}
          aria-controls={legsId}
        >
          <ChevronDownIcon aria-hidden="true" className={folded ? "size-4" : "size-4 rotate-180"} />
        </button>

        <div id={legsId} hidden={folded} className={styles.content}>
          <div className={styles.legs}>
            <MorphoLoanBalance side="Collateral" position={collateral} rate={collateralRate} />
            <MorphoLoanBalance side="Debt" position={debt} rate={debtRate} />
          </div>
          {actionStrip}
        </div>

        <button
          type="button"
          aria-expanded={detailsOpen}
          aria-controls={detailsId}
          hidden={folded}
          onClick={toggleDetails}
          className={styles.detailToggle}
          aria-label="Loan details"
          title="Loan details"
        >
          <span className={styles.detailText}>Loan details</span>
          <ChevronDownIcon
            aria-hidden="true"
            className={`size-3.5 ${styles.detailChevron} ${detailsOpen ? "rotate-180" : ""}`}
          />
          <EllipsisHorizontalIcon aria-hidden="true" className={`size-5 ${styles.detailEllipsis}`} />
        </button>
        {automationActive && automation && <div className={styles.activeAutomation}>{automation}</div>}
        <div id={detailsId} hidden={!detailsOpen} className={styles.more}>
          <dl>
            <dt>Annualized at current rates</dt>
            <dd>{hasYield ? formatCurrencyCompact(metrics.netAnnualYield) : "Unavailable"}</dd>
          </dl>
          {!automationActive && automation}
          {marketUrl && (
            <a
              href={marketUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View ${pair} on Morpho`}
              className={styles.tool}
            >
              View market on Morpho <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
