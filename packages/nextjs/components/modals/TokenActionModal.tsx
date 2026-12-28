import { track } from "@vercel/analytics";
import { FC, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { ArrowUpRightIcon, CheckIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { SegmentedActionBar } from "../common/SegmentedActionBar";
import { TokenPill } from "../common/TokenDisplay";
import type { Call } from "starknet";
import { formatUnits } from "viem";
import { useAccount as useEvmAccount, useSwitchChain } from "wagmi";
import { AmountBox } from "~~/components/app-ui/AmountBox";
import { DialogHeadline, DialogMainButton, DialogShell } from "~~/components/app-ui/DialogShell";
import { LtvBar } from "~~/components/app-ui/LtvBar";
import { TokenIcon } from "~~/components/app-ui/TokenIcon";
import { getChainName } from "~~/utils/chainConfig";
import { formatUsdExact } from "~~/utils/formatNumber";
import { getProtocolLogo } from "~~/utils/protocol";
import { getBlockExplorerTxLink } from "~~/utils/scaffold-eth/networks";
import type { Network } from "~~/hooks/useTokenBalance";
import { useAccount as useStarkAccount } from "~~/hooks/useAccount";
import formatPercentage from "~~/utils/formatPercentage";
import { PositionManager } from "~~/utils/position";
import { parseAmount, shouldShowInsufficientFunds } from "~~/utils/validation";

// --- Shared types for position calculations ---
type TokenAction = "Borrow" | "Deposit" | "Withdraw" | "Repay";

interface PositionCalculationsInput {
  action: TokenAction;
  amount: string;
  price: number;
  position?: PositionManager;
  hf?: number;
  utilization?: number;
  ltv?: number;
}

interface PositionCalculationsResult {
  beforeHf: number;
  beforeUtil: number;
  beforeLtv: number;
  afterHf: number;
  afterLtv: number;
}

/**
 * Hook to calculate position metrics (health factor, utilization, LTV) before and after an action.
 * Extracts common logic used by both TokenActionModal and TokenActionCard.
 */
function usePositionCalculations({
  action,
  amount,
  price,
  position,
  hf = 1.9,
  utilization = 65,
  ltv = 75,
}: PositionCalculationsInput): PositionCalculationsResult {
  const parsed = parseFloat(amount || "0");

  const beforePosition = useMemo(() => position ?? new PositionManager(0, 0), [position]);
  const afterPosition = useMemo(
    () => beforePosition.apply(action, parsed * price),
    [beforePosition, action, parsed, price],
  );

  const beforeHf = position ? beforePosition.healthFactor() : hf;
  const beforeUtil = position ? beforePosition.utilization() : utilization;
  const beforeLtv = position ? beforePosition.loanToValue() : ltv;
  const afterHf = position ? afterPosition.healthFactor() : hf;
  const afterLtv = position ? afterPosition.loanToValue() : ltv;

  // Override defaults for Deposit with no debt: HF = Infinity, LTV = 0%
  const isDepositNoDebtFallback = action === "Deposit" && !position;

  return {
    beforeHf: isDepositNoDebtFallback ? Infinity : beforeHf,
    beforeUtil,
    beforeLtv: isDepositNoDebtFallback ? 0 : beforeLtv,
    afterHf: isDepositNoDebtFallback ? Infinity : afterHf,
    afterLtv: isDepositNoDebtFallback ? 0 : afterLtv,
  };
}

/**
 * Calculates the after value based on the action type.
 * For Borrow/Deposit: adds to before value.
 * For Withdraw/Repay: subtracts from before value (minimum 0).
 */
function calculateAfterValue(action: TokenAction, before: number, parsedAmount: number): number {
  switch (action) {
    case "Borrow":
    case "Deposit":
      return before + parsedAmount;
    case "Withdraw":
    case "Repay":
      return Math.max(0, before - parsedAmount);
    default:
      return before;
  }
}

/**
 * Calculates the effective max borrowable amount based on position's free borrow capacity.
 */
function calculateEffectiveMax(
  action: TokenAction,
  position: PositionManager | undefined,
  tokenUsdPrice: number | undefined,
  decimals: number,
  fallbackMax: bigint | undefined,
): bigint | undefined {
  if (action !== "Borrow" || !position || !tokenUsdPrice) return fallbackMax;
  const freeUsd = position.freeBorrowUsd();
  if (freeUsd <= 0 || tokenUsdPrice === 0) return 0n;
  const amount = Math.floor((freeUsd / tokenUsdPrice) * 10 ** decimals);
  return BigInt(amount);
}

// --- Shared hook for TokenActionModal and TokenActionCard state ---
interface UseTokenActionStateInput {
  action: TokenAction;
  token: TokenInfo;
  before: number;
  position?: PositionManager;
  hf?: number;
  utilization?: number;
  ltv?: number;
  max?: bigint;
}

interface UseTokenActionStateResult {
  amount: string;
  setAmount: (value: string) => void;
  parsed: number;
  price: number;
  decimals: number;
  effectiveMax: bigint | undefined;
  afterValue: number;
  beforeHfEffective: number;
  beforeUtil: number;
  beforeLtvEffective: number;
  afterHfEffective: number;
  afterLtvEffective: number;
}

/**
 * Shared hook that encapsulates common state and calculations for TokenActionModal and TokenActionCard.
 * Eliminates duplication of amount state, position calculations, effectiveMax, and afterValue logic.
 */
function useTokenActionState({
  action,
  token,
  before,
  position,
  hf = 1.9,
  utilization = 65,
  ltv = 75,
  max,
}: UseTokenActionStateInput): UseTokenActionStateResult {
  const [amount, setAmount] = useState("");
  const parsed = parseFloat(amount || "0");
  const price = token.usdPrice || 0;
  const decimals = token.decimals || 18;

  const {
    beforeHf: beforeHfEffective,
    beforeUtil,
    beforeLtv: beforeLtvEffective,
    afterHf: afterHfEffective,
    afterLtv: afterLtvEffective,
  } = usePositionCalculations({
    action,
    amount,
    price,
    position,
    hf,
    utilization,
    ltv,
  });

  const effectiveMax = useMemo(
    () => calculateEffectiveMax(action, position, token.usdPrice, decimals, max),
    [action, position, token.usdPrice, decimals, max],
  );

  const afterValue = useMemo(
    () => calculateAfterValue(action, before, parsed),
    [action, before, parsed],
  );

  return {
    amount,
    setAmount,
    parsed,
    price,
    decimals,
    effectiveMax,
    afterValue,
    beforeHfEffective,
    beforeUtil,
    beforeLtvEffective,
    afterHfEffective,
    afterLtvEffective,
  };
}

// --- Shared component for After metrics grid ---
export interface AfterMetricsGridProps {
  action: TokenAction;
  afterHf: number;
  afterLtv: number;
  afterValue: number;
  tokenIcon: string;
  tokenName: string;
}

/**
 * Renders the "After" metrics grid showing Health Factor, Loan To Value, and Debt/Balance.
 * Used by both TokenActionModal and TokenActionCard.
 */
export const AfterMetricsGrid: FC<AfterMetricsGridProps> = ({
  action,
  afterHf,
  afterLtv,
  afterValue,
  tokenIcon,
  tokenName,
}) => {
  const hfTextColor = !Number.isFinite(afterHf)
    ? "text-success"
    : afterHf >= 4
      ? "text-success"
      : afterHf > 2
        ? "text-warning"
        : "text-error";
  const thirdLabel = action === "Borrow" || action === "Repay" ? "Debt" : "Balance";

  return (
    <div className="pt-2 text-xs">
      <div className="grid grid-cols-3">
        <div className="text-center opacity-70">Health Factor</div>
        <div className="border-base-300 border-l text-center opacity-70">Loan To Value</div>
        <div className="border-base-300 border-l text-center opacity-70">{thirdLabel}</div>
      </div>
      <div className="mt-1 grid grid-cols-3 items-center">
        <div className={`text-center ${hfTextColor}`}>
          {Number.isFinite(afterHf) ? afterHf.toFixed(2) : "\u221e"}
        </div>
        <div className="border-base-300 border-l text-center">{formatPercentage(afterLtv)}%</div>
        <div className="border-base-300 flex items-center justify-center gap-2 border-l">
          <TokenPill value={afterValue} icon={tokenIcon} name={tokenName} />
        </div>
      </div>
    </div>
  );
};

export interface TokenInfo {
  name: string;
  icon: string;
  address: string;
  currentRate: number;
  usdPrice?: number;
  decimals?: number;
}

export interface TokenActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  action: "Borrow" | "Deposit" | "Withdraw" | "Repay";
  apyLabel: string;
  apy: number;
  token: TokenInfo;
  protocolName?: string;
  metricLabel: string;
  before: number;
  balance: bigint;
  percentBase?: bigint;
  max?: bigint;
  network: Network;
  chainId?: number;
  buildTx?: (amount: string, isMax: boolean) => any;
  buildCalls?: (
    amount: string,
    isMax: boolean,
  ) => Promise<Call | Call[] | null | undefined> | Call | Call[] | null | undefined;
  hf?: number;
  utilization?: number;
  ltv?: number;
  position?: PositionManager;
  onConfirm?: (amount: string, isMax?: boolean) => Promise<unknown> | void;
  renderExtraContent?: () => ReactNode; // Optional content to render before action button
}

const format = (num: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(num);

// Display APY/APR consistently as percentages

const HealthFactor = ({ value }: { value: number }) => {
  const isFiniteValue = Number.isFinite(value);
  const percent = isFiniteValue ? Math.min(100, Math.max(0, ((value - 1) / 3) * 100)) : 100;
  const barStyle = useMemo(() => ({ width: `${percent}%` }), [percent]);
  return (
    <div className="flex flex-col text-xs">
      <span className="text-base-content/50 mb-1">Health Factor</span>
      <div className="flex items-center gap-2">
        <div className="bg-base-300 h-1.5 w-20 overflow-hidden rounded-full">
          <div className="bg-base-content/60 h-full rounded-full" style={barStyle} />
        </div>
        <span className="text-base-content font-medium">{isFiniteValue ? value.toFixed(2) : "∞"}</span>
      </div>
    </div>
  );
};

// Render a labeled bar with percentage for Loan To Value
const LoanToValueBar = ({ value }: { value: number }) => {
  const barStyle = useMemo(() => ({ width: `${value}%` }), [value]);
  return (
    <div className="flex flex-col text-xs">
      <span className="text-base-content/50 mb-1">Loan To Value</span>
      <div className="flex items-center gap-2">
        <div className="bg-base-300 h-1.5 w-20 overflow-hidden rounded-full">
          <div className="bg-base-content/60 h-full rounded-full" style={barStyle} />
        </div>
        <span className="text-base-content font-medium">{formatPercentage(value)}%</span>
      </div>
    </div>
  );
};

// TokenPill imported from common/TokenDisplay.tsx for standardized token display

type PercentOnChange = (amount: string, isMax: boolean) => void;

export const PercentInput: FC<{
  balance: bigint;
  decimals: number;
  price?: number;
  onChange: PercentOnChange;
  percentBase?: bigint;
  max?: bigint;
  resetTrigger?: boolean;
  insufficientFunds?: boolean;
}> = ({ balance, decimals, price = 0, onChange, percentBase, max, resetTrigger, insufficientFunds }) => {
  const [amount, setAmount] = useState("");
  const [active, setActive] = useState<number | null>(null);

  // Reset amount when resetTrigger changes (modal reopens)
  useEffect(() => {
    setAmount("");
    setActive(null);
  }, [resetTrigger]);
  const setPercent = useCallback((p: number) => {
    const base = percentBase ?? balance;
    const val = (base * BigInt(p)) / 100n;
    const formatted = formatUnits(val, decimals);
    setAmount(formatted);
    setActive(p);
    onChange(formatted, p === 100);
  }, [percentBase, balance, decimals, onChange]);
  const handleChange = useCallback((val: string) => {
    const result = parseAmount(val || "0", decimals);
    let parsed = result.value ?? 0n;
    const base = percentBase ?? balance;
    const limit = max ?? base;
    const isMaxFlag = false;
    if (limit > 0n && parsed >= limit) {
      parsed = limit;
      val = formatUnits(limit, decimals);
    }
    setAmount(val);
    setActive(null);
    onChange(val, isMaxFlag);
  }, [decimals, percentBase, balance, max, onChange]);
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    handleChange(e.target.value);
  }, [handleChange]);
  const handleSetPercent25 = useCallback(() => setPercent(25), [setPercent]);
  const handleSetPercent50 = useCallback(() => setPercent(50), [setPercent]);
  const handleSetPercent100 = useCallback(() => setPercent(100), [setPercent]);
  const percentHandlers = useMemo(() => ({
    25: handleSetPercent25,
    50: handleSetPercent50,
    100: handleSetPercent100,
  }), [handleSetPercent25, handleSetPercent50, handleSetPercent100]);
  const usd = (parseFloat(amount || "0") * price).toFixed(2);
  return (
    <>
      <div className="relative">
        <input
          type="number"
          value={amount}
          onChange={handleInputChange}
          placeholder="0.0"
          className="bg-base-200/50 border-base-300/50 text-base-content placeholder:text-base-content/30 focus:border-base-content/30 w-full rounded-lg border px-4 py-3 pr-24 focus:outline-none"
        />
        {insufficientFunds && (
          <div className="absolute -top-4 right-1 z-10">
            <span className="badge badge-error badge-sm whitespace-nowrap">Insufficient funds</span>
          </div>
        )}
        <div className="divide-base-300 absolute inset-y-0 right-3 flex items-center divide-x text-xs">
          {([25, 50, 100] as const).map(p => (
            <button
              key={p}
              type="button"
              onClick={percentHandlers[p]}
              className={`px-1 ${active === p ? "underline" : ""}`}
            >
              {p}%
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 text-center text-xs opacity-70">≈ ${usd}</div>
    </>
  );
};

export const LeftMetrics: FC<{
  hf: number;
  utilization: number;
  ltv: number;
  metricLabel: string;
  metricValue: number;
  token: TokenInfo;
}> = ({ hf, ltv, metricLabel, metricValue, token }) => (
  <div className="bg-base-200/50 border-base-300/50 w-full space-y-4 border-b p-5 text-sm md:w-52 md:border-b-0 md:border-r">
    <div className="text-base-content/70 text-xs font-medium uppercase tracking-wider">Before</div>
    <div className="space-y-4">
      <HealthFactor value={hf} />
      <LoanToValueBar value={ltv} />
      <div className="flex items-center justify-between text-xs">
        <span className="text-base-content/50">{metricLabel}</span>
        <TokenPill value={metricValue} icon={token.icon} name={token.name} />
      </div>
    </div>
  </div>
);

// ── Redesigned dialog (docs/redesign/screens/deposit.html, withdraw, borrow, repay) ──────────────

const ACTION_COPY: Record<TokenAction, { past: string; balanceLabel: string; rateWord: "APY" | "APR" }> = {
  Deposit: { past: "Deposited", balanceLabel: "In your wallet", rateWord: "APY" },
  Withdraw: { past: "Withdrew", balanceLabel: "Supplied", rateWord: "APY" },
  Borrow: { past: "Borrowed", balanceLabel: "You can borrow", rateWord: "APR" },
  Repay: { past: "Repaid", balanceLabel: "In your wallet", rateWord: "APR" },
};

/** Token amounts: 2 decimals, or 4 when below 1 (HANDOFF.md, "Wording") */
const formatTokenAmount = (value: number) => {
  const digits = value !== 0 && Math.abs(value) < 1 ? 4 : 2;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

/** Whole dollars, for a before / after pair that has to fit half a phone's width */
const formatUsdWhole = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A short, readable reason from whatever the wallet or the router threw */
const describeError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (/user rejected|user denied|rejected the request/i.test(message)) return "You declined it in your wallet.";
  const firstLine = message.split("\n")[0].trim();
  return firstLine ? (firstLine.length > 160 ? `${firstLine.slice(0, 157)}...` : firstLine) : "The transaction did not go through.";
};

const Arrow = () => (
  <span aria-hidden="true" className="text-k-muted mx-1.5">
    {"\u2192"}
  </span>
);

/** "before -> after" for one figure; just the figure when nothing changes */
const Change: FC<{ before: string; after: string; afterClassName?: string }> = ({ before, after, afterClassName = "text-k-text" }) =>
  before === after ? (
    <span className="text-k-text">{before}</span>
  ) : (
    <>
      <span className="text-k-muted">{before}</span>
      <Arrow />
      <span className={`font-semibold ${afterClassName}`}>{after}</span>
      <span className="sr-only">
        {" "}
        (from {before} to {after})
      </span>
    </>
  );

export const TokenActionModal: FC<TokenActionModalProps> = ({
  isOpen,
  onClose,
  action,
  apy,
  token,
  protocolName,
  metricLabel,
  before,
  balance,
  percentBase,
  max,
  network,
  chainId,
  position,
  onConfirm,
  renderExtraContent,
}) => {
  const { address: evmAddress, chain } = useEvmAccount();
  const { address: starkAddress } = useStarkAccount();
  const { switchChain, isPending: isSwitchingChain } = useSwitchChain();

  const [amount, setAmount] = useState("");
  const [isMax, setIsMax] = useState(false);
  const [txState, setTxState] = useState<"idle" | "pending" | "success" | "error">("idle");
  const [txError, setTxError] = useState("");
  const [txHash, setTxHash] = useState<string>();
  const wasOpenRef = useRef(false);

  const copy = ACTION_COPY[action];
  const decimals = token.decimals || 18;
  // 0 means the price is unknown: dollar figures and "after" figures become a dash, never a guess
  const price = token.usdPrice && token.usdPrice > 0 ? token.usdPrice : 0;
  const parsedNumber = Math.max(0, Number.parseFloat(amount || "0") || 0);

  const parsedAmountResult = useMemo(() => parseAmount(amount, decimals), [amount, decimals]);
  const parsedAmount = parsedAmountResult.value;
  const isAmountPositive = parsedAmountResult.isPositive;

  // Borrow is limited by the position's free borrow capacity, the others by what the caller passes
  const effectiveMax = useMemo(
    () => calculateEffectiveMax(action, position, token.usdPrice, decimals, max),
    [action, position, token.usdPrice, decimals, max],
  );
  const shortcutBase = percentBase ?? (action === "Borrow" ? effectiveMax : undefined) ?? balance;
  const limit = effectiveMax ?? shortcutBase;

  // Position today and after this action. Health factor and LTV are only shown when the position
  // and its limits are known: there is no default health factor (HANDOFF.md, rule 2).
  const changeUsd = parsedNumber * price;
  const canProject = !!position && (price > 0 || parsedNumber === 0);
  const nextPosition = useMemo(
    () => (position && canProject ? position.apply(action, changeUsd) : undefined),
    [position, canProject, action, changeUsd],
  );
  const limitsKnown = !!position && (position.lltvBps > 0 || position.ltvBps > 0);
  const hfBefore = position && limitsKnown && position.borrowedUsd > 0 ? position.healthFactor() : null;
  const hfAfter = nextPosition && limitsKnown && nextPosition.borrowedUsd > 0 ? nextPosition.healthFactor() : null;
  const hasDebtAfter = !!nextPosition && nextPosition.borrowedUsd > 0;
  const ltvBefore = position && position.suppliedUsd > 0 ? position.loanToValue() : null;
  const ltvAfter = nextPosition && nextPosition.suppliedUsd > 0 ? nextPosition.loanToValue() : null;
  const liquidationLtv = position && position.lltvBps > 0 ? position.lltvBps / 100 : null;
  const isTight = hfAfter !== null && hfAfter < 1.25;
  const afterValue = calculateAfterValue(action, before, parsedNumber);

  // Why the amount can't be used, if it can't
  const walletShort = shouldShowInsufficientFunds(action, parsedAmount, balance);
  const moreThanOwed = action === "Repay" && !walletShort && parsedAmount !== null && percentBase !== undefined && parsedAmount > percentBase;
  const overBorrowLimit = action === "Borrow" && parsedAmount !== null && limit !== undefined && parsedAmount > limit;
  const overWithdrawLimit =
    action === "Withdraw" && parsedAmount !== null && (parsedAmount > limit || (hfAfter !== null && hfAfter < 1));
  const isOver = walletShort || moreThanOwed || overBorrowLimit || overWithdrawLimit;

  const isCorrectChain = network !== "evm" || !chainId || chain?.id === chainId;
  const isWalletConnected = network === "evm" ? Boolean(evmAddress) : Boolean(starkAddress);
  const chainLabel = chainId ? capitalise(getChainName(chainId) ?? "the right network") : "";
  const isPending = txState === "pending";
  const amountLabel = `${formatTokenAmount(parsedNumber)} ${token.name}`;

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setTxState("idle");
      setTxError("");
      setTxHash(undefined);
      track("token_action_modal_open", {
        action,
        tokenName: token.name,
        tokenAddress: token.address,
        network,
        protocol: protocolName ?? "unknown",
      });
    }
    wasOpenRef.current = isOpen;
  }, [action, isOpen, network, protocolName, token.address, token.name]);

  const handleClose = useCallback(() => {
    setAmount("");
    setIsMax(false);
    setTxState("idle");
    setTxError("");
    onClose();
  }, [onClose]);

  const handleAmountChange = useCallback((value: string) => {
    setAmount(value);
    setIsMax(false);
  }, []);

  const handlePercent = useCallback(
    (percent: 25 | 50 | 100) => {
      setAmount(formatUnits((shortcutBase * BigInt(percent)) / 100n, decimals));
      setIsMax(percent === 100);
    },
    [shortcutBase, decimals],
  );

  const handleSwitchChain = useCallback(() => {
    // The amount stays in state, so it is still there after the switch
    if (chainId) switchChain?.({ chainId });
  }, [chainId, switchChain]);

  const handleConfirm = useCallback(async () => {
    const trackingBase = {
      action,
      tokenName: token.name,
      tokenAddress: token.address,
      network,
      protocol: protocolName ?? "unknown",
      amount,
      isMax,
    };
    try {
      setTxState("pending");
      setTxError("");
      track("token_action_tx_begin", trackingBase);
      const result = await onConfirm?.(amount, isMax);
      // Some flows hand back the transaction hash; show a link when they do
      if (typeof result === "string" && /^0x[0-9a-fA-F]{64}$/.test(result)) setTxHash(result);
      setTxState("success");
      track("token_action_tx_complete", { ...trackingBase, status: "success" });
    } catch (e) {
      console.error(e);
      setTxError(describeError(e));
      setTxState("error");
      track("token_action_tx_complete", {
        ...trackingBase,
        status: "error",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }, [action, token.name, token.address, network, protocolName, amount, isMax, onConfirm]);

  // ── What the dialog leads with ────────────────────────────────────────────────────────────────
  const yearlyUsd = changeUsd * (apy / 100);
  const hasYearly = isAmountPositive && price > 0 && apy > 0;
  let headline: string;
  let headlineTone: "plain" | "better" | "risk" | "muted" = "plain";
  if (action === "Repay") {
    headline = hasYearly ? `Save ${formatUsdExact(yearlyUsd)} a year` : `Repay ${token.name}`;
    if (hasYearly) headlineTone = "better";
  } else if (action === "Borrow") {
    headline = hasYearly ? `Costs ${formatUsdExact(yearlyUsd)} a year` : `Borrow ${token.name}`;
    if (isTight) headlineTone = "risk";
  } else if (hfAfter !== null) {
    const verb = action === "Deposit" ? "rises to" : "falls to";
    headline = isAmountPositive ? `Health factor ${verb} ${hfAfter.toFixed(2)}` : `Health factor ${hfAfter.toFixed(2)}`;
    headlineTone = isTight ? "risk" : action === "Deposit" && isAmountPositive ? "better" : "plain";
  } else if (action === "Deposit") {
    headline = hasYearly ? `Earns ${formatUsdExact(yearlyUsd)} a year` : `Deposit ${token.name}`;
    if (hasYearly) headlineTone = "better";
  } else {
    headline = `Withdraw ${token.name}`;
  }
  if (isOver) headlineTone = "muted";

  const rateText = `${apy.toFixed(2)}% ${copy.rateWord}`;
  const detail =
    action === "Repay" || action === "Borrow"
      ? `${rateText}. You owe ${formatTokenAmount(before)} ${token.name}`
      : action === "Withdraw"
        ? `${rateText} stops on what you take out`
        : rateText;

  // ── Messages under the figures ───────────────────────────────────────────────────────────────
  let message = "";
  if (walletShort) {
    message = `You have ${formatTokenAmount(Number(formatUnits(balance, decimals)))} ${token.name} in your wallet.`;
  } else if (moreThanOwed) {
    message = `You owe ${formatTokenAmount(before)} ${token.name}.`;
  } else if (overBorrowLimit) {
    message = `The most you can borrow here is ${formatTokenAmount(Number(formatUnits(limit, decimals)))} ${token.name}.`;
  } else if (overWithdrawLimit) {
    message =
      parsedAmount !== null && parsedAmount > limit
        ? `The most you can withdraw is ${formatTokenAmount(Number(formatUnits(limit, decimals)))} ${token.name}.`
        : "Your loan needs the rest as collateral.";
  } else if (isAmountPositive && (action === "Withdraw" || action === "Borrow") && hfAfter !== null && hfAfter < 1.1) {
    message = "This leaves almost no room before liquidation.";
  } else if (isAmountPositive && (action === "Withdraw" || action === "Borrow") && isTight) {
    message = "This leaves you close to liquidation.";
  }

  // ── Main button: what will happen, or why it can't ────────────────────────────────────────────
  let buttonLabel: string;
  let buttonDisabled = true;
  let buttonAction = handleConfirm;
  if (isPending) {
    buttonLabel = "Confirm in your wallet";
  } else if (!isWalletConnected) {
    buttonLabel = "Connect a wallet first";
  } else if (!isCorrectChain) {
    buttonLabel = isSwitchingChain ? "Confirm in your wallet" : `Switch to ${chainLabel}`;
    buttonDisabled = isSwitchingChain;
    buttonAction = handleSwitchChain as typeof handleConfirm;
  } else if (!isAmountPositive) {
    buttonLabel = "Enter an amount";
  } else if (walletShort) {
    buttonLabel = `Not enough ${token.name}`;
  } else if (moreThanOwed) {
    buttonLabel = "More than you owe";
  } else if (isOver) {
    buttonLabel = "Over your limit";
  } else {
    buttonLabel = txState === "error" ? "Try again" : `${action} ${amountLabel}`;
    buttonDisabled = false;
  }

  const hasHealth = hfBefore !== null || hfAfter !== null;
  const thirdIsDebt = action === "Borrow" || action === "Repay";
  const showSupplied = !thirdIsDebt && !!position && !!nextPosition;
  const explorerLink = txHash && chainId ? getBlockExplorerTxLink(chainId, txHash) : "";

  const subtitle = protocolName ? (
    <>
      <Image src={getProtocolLogo(protocolName)} alt="" width={16} height={16} className="size-4 flex-none rounded-full object-contain" />
      <span className="truncate">
        {protocolName}
        {chainLabel && network === "evm" ? ` on ${chainLabel}` : ""}
      </span>
    </>
  ) : undefined;

  return (
    <DialogShell
      isOpen={isOpen}
      onClose={handleClose}
      title={`${action} ${token.name}`}
      icon={<TokenIcon src={token.icon} symbol={token.name} size={36} />}
      subtitle={subtitle}
      footer={
        txState === "success" ? undefined : (
          <>
            {renderExtraContent && renderExtraContent()}
            {!isCorrectChain && isWalletConnected && !isPending && (
              <p className="text-k-muted m-0 mb-2 text-sm">Your amount is kept while you switch.</p>
            )}
            <DialogMainButton onClick={buttonAction} disabled={buttonDisabled} busy={isPending}>
              {buttonLabel}
            </DialogMainButton>
          </>
        )
      }
    >
      {txState === "success" ? (
        // The dialog becomes a result
        <div className="flex flex-col gap-[22px] pb-1 pt-3.5" role="status">
          <span className="bg-k-accent-tint grid size-16 place-items-center rounded-full">
            <CheckIcon aria-hidden="true" className="text-k-accent size-[30px]" />
          </span>
          <div>
            <p className="font-display m-0 text-3xl font-medium leading-[1.1] tracking-[-0.02em]">
              {copy.past} {amountLabel}
            </p>
            {hasDebtAfter && hfAfter !== null && ltvAfter !== null ? (
              <p className="text-k-muted m-0 mt-2">
                Your health factor is now <span className="text-k-text">{hfAfter.toFixed(2)}</span> and your LTV is{" "}
                <span className="text-k-text">{ltvAfter.toFixed(1)}%</span>.
              </p>
            ) : (
              <p className="text-k-muted m-0 mt-2">It can take a moment to show in your positions.</p>
            )}
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="bg-k-accent text-k-on-accent h-[52px] flex-1 rounded-[26px] font-semibold hover:brightness-105"
            >
              Close
            </button>
            {explorerLink && (
              <a
                href={explorerLink}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-k-raised hover:bg-k-segment flex h-[52px] flex-1 items-center justify-center gap-2 rounded-[26px]"
              >
                Transaction
                <ArrowUpRightIcon aria-hidden="true" className="text-k-muted size-4" />
              </a>
            )}
          </div>
        </div>
      ) : (
        <>
          <DialogHeadline tone={headlineTone} detail={detail}>
            {headline}
          </DialogHeadline>

          <AmountBox
            value={amount}
            onChange={handleAmountChange}
            tokenSymbol={token.name}
            tokenIcon={token.icon}
            balanceLabel={`${copy.balanceLabel}: ${formatTokenAmount(Number(formatUnits(action === "Borrow" ? limit : balance, decimals)))}`}
            usdValue={price > 0 ? formatUsdExact(changeUsd) : null}
            onPercent={handlePercent}
            disabled={isPending}
          />

          {/* What it does to the position. Only what is known is shown. */}
          {(ltvBefore !== null || hasHealth || showSupplied || thirdIsDebt) && (
            <div className="flex flex-col gap-4">
              {ltvBefore !== null && liquidationLtv !== null && (ltvBefore > 0 || (ltvAfter ?? 0) > 0) && (
                <div>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <span>
                      <span className="text-k-muted">LTV </span>
                      <Change
                        before={`${ltvBefore.toFixed(1)}%`}
                        after={ltvAfter !== null ? `${ltvAfter.toFixed(1)}%` : "\u2014"}
                        afterClassName={isTight ? "text-k-risk" : "text-k-text"}
                      />
                    </span>
                    <span className="text-k-muted text-sm">Liquidation at {liquidationLtv.toFixed(1)}%</span>
                  </div>
                  <LtvBar ltv={ltvBefore} nextLtv={ltvAfter ?? undefined} liquidationLtv={liquidationLtv} />
                </div>
              )}
              <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 [&>div]:min-w-0">
                {hasHealth && (
                  <div>
                    <dt className="text-k-muted text-sm">Health factor</dt>
                    <dd className="m-0 text-[17px]">
                      <Change
                        before={hfBefore !== null ? hfBefore.toFixed(2) : "No debt"}
                        after={hfAfter !== null ? hfAfter.toFixed(2) : hasDebtAfter || !nextPosition ? "\u2014" : "No debt"}
                        afterClassName={isTight ? "text-k-risk" : "text-k-text"}
                      />
                    </dd>
                  </div>
                )}
                {thirdIsDebt ? (
                  <div>
                    <dt className="text-k-muted text-sm">{metricLabel || "Debt"}</dt>
                    <dd className="m-0 text-[17px]">
                      <Change before={formatTokenAmount(before)} after={formatTokenAmount(afterValue)} /> <span className="text-k-muted">{token.name}</span>
                    </dd>
                  </div>
                ) : showSupplied ? (
                  <div>
                    <dt className="text-k-muted text-sm">Supplied</dt>
                    <dd className="m-0 text-[17px]">
                      <Change before={formatUsdWhole(position.suppliedUsd)} after={formatUsdWhole(nextPosition.suppliedUsd)} />
                    </dd>
                  </div>
                ) : (
                  <div>
                    <dt className="text-k-muted text-sm">{metricLabel || "Balance"}</dt>
                    <dd className="m-0 text-[17px]">
                      <Change before={formatTokenAmount(before)} after={formatTokenAmount(afterValue)} /> <span className="text-k-muted">{token.name}</span>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* role="status": read out while typing */}
          <div role="status" className="empty:hidden">
            {message && <p className={`m-0 ${isOver ? "text-k-muted" : "text-k-warn"}`}>{message}</p>}
            {txState === "error" && (
              <div className="mt-1 flex items-start gap-3">
                <span className="bg-k-risk-tint grid size-9 flex-none place-items-center rounded-full">
                  <XMarkIcon aria-hidden="true" className="text-k-risk size-5" />
                </span>
                <p className="m-0">
                  <span className="text-k-text font-semibold">Nothing was moved.</span>{" "}
                  <span className="text-k-warn">{txError}</span>
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </DialogShell>
  );
};

// Card version for demos: non-interactive confirm
export const TokenActionCard: FC<Omit<TokenActionModalProps, "isOpen" | "onClose"> & { disabledConfirm?: boolean }> = ({
  action,
  apyLabel,
  apy,
  token,
  protocolName,
  metricLabel,
  before,
  balance,
  percentBase,
  max,
  hf = 1.9,
  utilization = 65,
  ltv = 75,
  position,
}) => {
  // Use shared hook for common state and calculations
  const {
    setAmount,
    decimals,
    effectiveMax,
    afterValue,
    beforeHfEffective,
    beforeUtil,
    beforeLtvEffective,
    afterHfEffective,
    afterLtvEffective,
  } = useTokenActionState({
    action,
    token,
    before,
    position,
    hf,
    utilization,
    ltv,
    max,
  });

  const handleCardChange = useCallback((val: string) => {
    setAmount(val);
  }, [setAmount]);

  const handleDemoClick = useCallback(() => {
    console.debug("Demo confirm disabled");
  }, []);

  const cardActions = useMemo(() => [
    { key: "confirm", label: action, onClick: handleDemoClick, disabled: true, variant: "ghost" as const }
  ], [action, handleDemoClick]);

  return (
    <div className="card bg-base-100 border-base-300 overflow-hidden rounded-none border">
      <div className="flex flex-col md:flex-row">
        <LeftMetrics
          hf={beforeHfEffective}
          utilization={beforeUtil}
          ltv={beforeLtvEffective}
          metricLabel={metricLabel}
          metricValue={before}
          token={token}
        />
        <div className="flex-1 space-y-4 p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-xl font-bold">{action} {token.name}</h3>
              <Image src={token.icon} alt={token.name} width={32} height={32} />
            </div>
            {protocolName && <div className="text-base-content/70 text-sm">{protocolName}</div>}
          </div>
          <div className="text-base-content/70 flex items-center justify-between text-xs">
            <span>{apyLabel} {formatPercentage(apy)}%</span>
            <span>Balance: {format(Number(formatUnits(balance, decimals)))}</span>
          </div>
          <PercentInput
            balance={balance}
            decimals={decimals}
            price={token.usdPrice}
            onChange={handleCardChange}
            percentBase={percentBase ?? (action === "Borrow" ? effectiveMax : undefined)}
            max={effectiveMax}
            resetTrigger={true}
          />
          <AfterMetricsGrid
            action={action}
            afterHf={afterHfEffective}
            afterLtv={afterLtvEffective}
            afterValue={afterValue}
            tokenIcon={token.icon}
            tokenName={token.name}
          />
          <div className="pt-2">
            <SegmentedActionBar
              className="w-full"
              autoCompact
              actions={cardActions}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
