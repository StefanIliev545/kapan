"use client";

import { type ChangeEvent, type ReactNode, useCallback, useId } from "react";
import { TokenIcon } from "./TokenIcon";

export interface AmountBoxProps {
  /** "Amount", "You sell" ... */
  label?: string;
  /** Right of the label: "In your wallet: 3,240.55" */
  balanceLabel?: ReactNode;
  /** What is typed, as text. The parent owns it. */
  value: string;
  onChange: (value: string) => void;
  tokenSymbol: string;
  tokenIcon: string;
  /** Replaces the plain token label, e.g. a token picker button */
  tokenSlot?: ReactNode;
  /** Dollar value of what is typed, already formatted. Null when the price is unknown: shows a dash. */
  usdValue: string | null;
  /** Called with 25, 50 or 100 (Max). Leave out to hide the shortcuts. */
  onPercent?: (percent: 25 | 50 | 100) => void;
  disabled?: boolean;
}

/** Keeps digits and one decimal point; turns a comma into a point */
const sanitise = (raw: string) => {
  const cleaned = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length > 0 ? `${whole}.${rest.join("")}` : whole;
};

/**
 * Amount box of the redesigned dialogs (HANDOFF.md, "Components to build"): label, balance on the
 * right, large input, token, dollar value, 25% / 50% / Max.
 *
 * The number never truncates: its size follows the dialog's width (`cqi`, see DialogShell).
 * It is a text input with a decimal keypad, not type="number", so nothing is rounded or
 * reformatted while typing and the scroll wheel can't change the amount.
 */
export const AmountBox = ({
  label = "Amount",
  balanceLabel,
  value,
  onChange,
  tokenSymbol,
  tokenIcon,
  tokenSlot,
  usdValue,
  onPercent,
  disabled,
}: AmountBoxProps) => {
  const inputId = useId();
  const handleChange = useCallback((event: ChangeEvent<HTMLInputElement>) => onChange(sanitise(event.target.value)), [onChange]);

  return (
    <div className="bg-k-bg rounded-k-box wide:bg-k-card px-[18px] pb-4 pt-3.5 focus-within:shadow-[inset_0_0_0_1px_var(--k-ring)]">
      <div className="text-k-muted flex justify-between gap-3 text-sm">
        <label htmlFor={inputId}>{label}</label>
        {balanceLabel && <span className="text-right">{balanceLabel}</span>}
      </div>
      <div className="flex items-center gap-3">
        <input
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          onChange={handleChange}
          disabled={disabled}
          className="k-amount-input font-display text-k-text placeholder:text-k-muted h-[60px] w-full min-w-0 border-0 bg-transparent p-0 text-[clamp(34px,9.6cqi,44px)] font-medium tracking-[-0.02em]"
        />
        {tokenSlot ?? (
          <span className="flex flex-none items-center gap-2 text-[17px] font-semibold">
            <TokenIcon src={tokenIcon} symbol={tokenSymbol} size={24} />
            <span className="max-w-[140px] truncate" title={tokenSymbol}>
              {tokenSymbol}
            </span>
          </span>
        )}
      </div>
      <div className="mt-1 flex min-h-11 items-center gap-2">
        <span className="text-k-muted flex-1">{usdValue ?? "\u2014"}</span>
        {onPercent &&
          ([25, 50, 100] as const).map(percent => (
            <button
              key={percent}
              type="button"
              disabled={disabled}
              onClick={() => onPercent(percent)}
              className="bg-k-raised hover:bg-k-segment h-11 rounded-[22px] px-4 transition-colors duration-150 disabled:opacity-50"
            >
              {percent === 100 ? "Max" : `${percent}%`}
            </button>
          ))}
      </div>
    </div>
  );
};
