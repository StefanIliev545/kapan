import type { SyntheticEvent } from "react";
import Image from "next/image";
import styles from "./MorphoLoanCard.module.css";
import { formatUnits } from "viem";
import { getPTShortName } from "~~/hooks/usePendlePTYields";
import { formatCurrencyCompact } from "~~/utils/formatNumber";

const tokenAmountFormat = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6 });

export type MorphoLoanAsset = {
  icon?: string;
  name: string;
  tokenBalance: bigint;
  tokenDecimals: number;
  tokenPrice: bigint;
  balance: number;
  currentRate: number;
};

export function showTokenFallback(event: SyntheticEvent<HTMLImageElement>) {
  const img = event.currentTarget;
  if (!img.src.endsWith("/logos/default.svg")) img.src = "/logos/default.svg";
}

type Props = { side: "Collateral" | "Debt"; position: MorphoLoanAsset; rate?: string };

export function MorphoLoanBalance({ side, position, rate }: Props) {
  const { name, icon, tokenBalance, tokenDecimals, tokenPrice, balance } = position;
  const amount = formatUnits(tokenBalance, tokenDecimals);
  const exactAmount = `${amount} ${name}`;
  const token = getPTShortName(name);
  const supplied = side === "Collateral";
  const value = tokenPrice > 0n ? formatCurrencyCompact(supplied ? balance : -balance) : "—";

  return (
    <dl className={styles.leg} aria-label={side}>
      <div className={styles.asset}>
        <dt>{side}</dt>
        <dd>
          <Image src={icon || "/logos/default.svg"} width={30} height={30} alt="" onError={showTokenFallback} />
          <span>{token}</span>
        </dd>
      </div>
      <div className={styles.balance}>
        <dt>Balance</dt>
        <dd data-sign={tokenPrice > 0n && balance !== 0 ? (supplied ? "positive" : "negative") : undefined}>{value}</dd>
        <dd className={styles.quantity} title={exactAmount}>
          <span aria-hidden="true">
            {tokenAmountFormat.format(Number(amount))} <span className={styles.unit}>{token}</span>
          </span>
          <span className="sr-only">{exactAmount}</span>
        </dd>
      </div>
      {rate !== undefined && (
        <div className={styles.rate}>
          <dt>{supplied ? "APY" : "Borrow APY"}</dt>
          <dd>{rate}</dd>
        </div>
      )}
    </dl>
  );
}
