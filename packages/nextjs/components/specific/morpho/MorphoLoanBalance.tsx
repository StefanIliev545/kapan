import { formatUnits } from "viem";
import { formatCurrencyCompact } from "~~/utils/formatNumber";
import formatPercentage from "~~/utils/formatPercentage";

const tokenAmountFormat = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6 });

type Props = {
  side: "Collateral" | "Debt";
  position: {
    name: string;
    tokenBalance: bigint;
    tokenDecimals: number;
    tokenPrice: bigint;
    balance: number;
    currentRate: number;
  };
};

export function MorphoLoanBalance({ side, position }: Props) {
  const { name, tokenBalance, tokenDecimals, tokenPrice, balance, currentRate } = position;
  const amount = formatUnits(tokenBalance, tokenDecimals);
  const exactAmount = `${amount} ${name}`;
  const displayAmount = tokenAmountFormat.format(Number(amount));

  return (
    <dl className="min-w-0 px-3 py-2">
      <dt className="text-base-content/60 text-xs">{side}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium tabular-nums" title={exactAmount}>
        <span aria-hidden="true">{displayAmount} {name}</span>
        <span className="sr-only">{exactAmount}</span>
      </dd>
      <dd className="text-base-content/65 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
        <span>{tokenPrice > 0n ? formatCurrencyCompact(balance) : "—"}</span>
        <span>{formatPercentage(currentRate)}% APY</span>
      </dd>
    </dl>
  );
}
