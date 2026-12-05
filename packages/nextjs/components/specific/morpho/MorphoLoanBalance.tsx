import { formatUnits } from "viem";
import { getPTShortName } from "~~/hooks/usePendlePTYields";
import { formatCurrencyCompact } from "~~/utils/formatNumber";
import styles from "./MorphoLoanCard.module.css";

const tokenAmountFormat = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6 });

export type MorphoLoanAsset = {
  name: string;
  tokenBalance: bigint;
  tokenDecimals: number;
  tokenPrice: bigint;
  balance: number;
  currentRate: number;
};

type Props = { side: "Collateral" | "Debt"; position: MorphoLoanAsset };

export function MorphoLoanBalance({ side, position }: Props) {
  const { name, tokenBalance, tokenDecimals, tokenPrice, balance } = position;
  const amount = formatUnits(tokenBalance, tokenDecimals);
  const exactAmount = `${amount} ${name}`;

  return (
    <dl className={styles.metric}>
      <dt>{side}</dt>
      <dd className={styles.amount} title={exactAmount}>
        <span aria-hidden="true">
          {tokenAmountFormat.format(Number(amount))} <span className={styles.unit}>{getPTShortName(name)}</span>
        </span>
        <span className="sr-only">{exactAmount}</span>
      </dd>
      <dd className={styles.annotation}>{tokenPrice > 0n ? formatCurrencyCompact(balance) : "—"}</dd>
    </dl>
  );
}
