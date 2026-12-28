/**
 * LTV bar of the redesign (docs/redesign/HANDOFF.md, "Components to build").
 *
 * The end of the bar is liquidation, not 100%. The solid part is what stays; the tinted part is
 * what the action being previewed changes: gold when it gets safer, grey when it adds risk, risk
 * colour when the result is tight. A tick marks the borrow limit or the auto-deleverage point.
 *
 * All values are loan-to-value in percent (46.4 for 46.4%).
 */
export interface LtvBarProps {
  /** LTV today */
  ltv: number;
  /** LTV at which the position is liquidated. The right end of the bar. */
  liquidationLtv: number;
  /** LTV after the action in the dialog, when previewing one */
  nextLtv?: number;
  /** Borrow limit or auto-deleverage point, drawn as a tick */
  markerLtv?: number;
  /** What the tick is, for screen readers: "Borrow limit" or "Auto-deleverage" */
  markerLabel?: string;
  className?: string;
}

/** Health factor below this is flagged, everywhere (HANDOFF.md, "When to warn") */
export const TIGHT_HEALTH_FACTOR = 1.25;

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export const LtvBar = ({ ltv, liquidationLtv, nextLtv, markerLtv, markerLabel = "Borrow limit", className = "" }: LtvBarProps) => {
  // Without a liquidation point there is no honest scale to draw (rule 2: numbers must be true)
  if (!(liquidationLtv > 0) || !Number.isFinite(ltv)) return null;

  const share = (value: number) => clamp((value / liquidationLtv) * 100);
  const result = nextLtv ?? ltv;
  // health factor = liquidation LTV / LTV
  const tight = result > 0 && liquidationLtv / result < TIGHT_HEALTH_FACTOR;

  const solidEnd = share(Math.min(ltv, result));
  const changeEnd = share(Math.max(ltv, result));
  const safer = nextLtv !== undefined && nextLtv < ltv;
  const changeClass = tight ? "bg-k-risk/55" : safer ? "bg-k-accent-dim" : "bg-k-neutral-bar";

  const text =
    `Loan to value ${ltv.toFixed(1)} percent` +
    (nextLtv !== undefined ? `, becomes ${nextLtv.toFixed(1)} percent` : "") +
    `. Liquidation at ${liquidationLtv.toFixed(1)} percent.` +
    (markerLtv !== undefined ? ` ${markerLabel} at ${markerLtv.toFixed(1)} percent.` : "");

  return (
    <div role="img" aria-label={text} className={`bg-k-raised relative h-2.5 rounded-[5px] ${className}`}>
      {changeEnd > solidEnd && (
        <span className={`absolute inset-y-0 left-0 rounded-[5px] ${changeClass}`} style={{ width: `${changeEnd}%` }} />
      )}
      <span
        className={`absolute inset-y-0 left-0 rounded-[5px] ${tight ? "bg-k-risk" : safer ? "bg-k-accent" : "bg-k-text"}`}
        style={{ width: `${solidEnd}%` }}
      />
      {markerLtv !== undefined && markerLtv > 0 && markerLtv < liquidationLtv && (
        <span className="bg-k-accent absolute -inset-y-0.5 w-0.5 rounded-sm" style={{ left: `${share(markerLtv)}%` }} />
      )}
    </div>
  );
};
