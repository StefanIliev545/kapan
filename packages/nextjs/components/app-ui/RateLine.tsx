import Image from "next/image";
import {
  DOWN_ROW_HEIGHT,
  type RatePoint,
  type RateRole,
  describeRateLine,
  layoutAcross,
  layoutDown,
} from "~~/utils/rateLine";

export interface RateLineProps {
  /** Every protocol to place on the line, in any order */
  points: RatePoint[];
  /** The user's current protocol (white ring) */
  youId?: string;
  /** The cheapest alternative (gold ring). The stretch between the two is the saving. */
  bestId?: string;
  /** Diameter of the "you" and "best" circles on the horizontal line. 60 in dialogs, 54 in the hero. */
  chip?: number;
  /**
   * "auto" (default) is horizontal from 760px and vertical below, as the design asks.
   * Force one when the line sits somewhere narrow at any window width.
   */
  orientation?: "auto" | "across" | "down";
  /** Text version for screen readers. Defaults to a sentence built from the points. */
  ariaLabel?: string;
  className?: string;
}

const ringClass = (role: RateRole) =>
  role === "best" ? "border-[3px] border-k-accent" : role === "you" ? "border-[3px] border-k-text" : "border border-k-ring";

const formatRate = (rate: number) => `${rate.toFixed(2)}%`;

const Logo = ({ point, size }: { point: RatePoint; size: number }) =>
  point.icon ? (
    <Image src={point.icon} alt="" width={size} height={size} className="rounded-full object-contain" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden="true" className="text-k-muted text-sm font-semibold">
      {point.name.slice(0, 1)}
    </span>
  );

// Decorative ticks on the axis, as drawn in docs/redesign/screens/positions.html
const TICKS = [3.8, 19.2, 34.6, 50, 65.4, 80.8, 96.2];
/** Room for a two-line label (rate + caption) above and below the circles */
const LABEL_ROOM = 74;
const SIDE_INSET = 30;

const Across = ({ points, youId, bestId, chip }: Required<Pick<RateLineProps, "points" | "chip">> & Pick<RateLineProps, "youId" | "bestId">) => {
  const layout = layoutAcross(points, bestId, youId, chip);
  const mid = LABEL_ROOM + chip / 2;

  return (
    <div className="relative" style={{ height: mid * 2, marginLeft: SIDE_INSET, marginRight: SIDE_INSET }}>
      <span className="bg-k-axis absolute h-0.5" style={{ left: -SIDE_INSET, right: -SIDE_INSET, top: mid - 1 }} />
      {TICKS.map(left => (
        <span key={left} className="bg-k-ring absolute h-2.5 w-px" style={{ left: `${left}%`, top: mid - 5 }} />
      ))}
      {layout.gap && (
        <span
          className="bg-k-accent absolute h-1.5"
          style={{ left: `${layout.gap.left}%`, width: `${layout.gap.width}%`, top: mid - 3 }}
        />
      )}
      {layout.points.map(p => (
        <span
          key={`dot-${p.id}`}
          className={`bg-k-bg absolute grid place-items-center rounded-full ${ringClass(p.role)}`}
          style={{ left: `${p.x}%`, top: mid + p.dy - p.size / 2, marginLeft: -p.size / 2, width: p.size, height: p.size }}
        >
          <Logo point={p} size={p.size - 22} />
        </span>
      ))}
      {layout.points.map(p => (
        <span
          key={`label-${p.id}`}
          className={`pointer-events-none absolute flex items-center whitespace-nowrap ${p.labelAbove ? "flex-col-reverse" : "flex-col"}`}
          style={{
            left: `${p.x}%`,
            top: mid + p.dy + (p.labelAbove ? -1 : 1) * (p.size / 2 + 6),
            transform: `translate(-50%, ${p.labelAbove ? "-100%" : "0"})`,
          }}
        >
          <span
            className={`font-display leading-[1.15] ${p.role ? "text-[30px]" : "text-xl"} ${p.role === "best" ? "text-k-accent" : "text-k-text"}`}
          >
            {formatRate(p.rate)}
          </span>
          <span className={`text-sm ${p.role ? "text-k-text" : "text-k-muted"}`}>{p.caption ?? p.name}</span>
        </span>
      ))}
    </div>
  );
};

const Down = ({ points, youId, bestId }: Pick<RateLineProps, "points" | "youId" | "bestId">) => {
  const layout = layoutDown(points, bestId, youId);
  return (
    <div className="relative" style={{ height: layout.height }}>
      {layout.gap && (
        <span className="bg-k-accent absolute left-[21px] w-1.5" style={{ top: layout.gap.top, height: layout.gap.height }} />
      )}
      {layout.rows.map(p => (
        <div
          key={p.id}
          className="absolute inset-x-0 flex items-center gap-3.5"
          style={{ top: p.y, height: DOWN_ROW_HEIGHT }}
        >
          <span className="grid w-12 flex-none place-items-center">
            <span
              className={`bg-k-bg grid place-items-center rounded-full ${ringClass(p.role)}`}
              style={{ width: p.size, height: p.size }}
            >
              <Logo point={p} size={p.size - 20} />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block truncate ${p.role ? "text-k-text" : "text-k-muted"}`}>{p.name}</span>
            {p.caption && <span className="text-k-muted block truncate text-sm">{p.caption}</span>}
          </span>
          <span
            className={`font-display flex-none ${p.role ? "text-[26px]" : "text-[19px]"} ${p.role === "best" ? "text-k-accent" : "text-k-text"}`}
          >
            {formatRate(p.rate)}
          </span>
        </div>
      ))}
    </div>
  );
};

/**
 * The rate line (docs/redesign/HANDOFF.md, rule 4): protocols sit on a line at the position of
 * their rate, and the gold stretch between "you" and "best" is the saving. Use it wherever rates
 * are compared. Layout rules live in utils/rateLine.ts.
 *
 * Gold here always means "better for the user": for borrow rates pass the lowest as `bestId`,
 * for supply rates the highest.
 * TODO: the dialogs make the points clickable to pick a destination (screens/refinance.html);
 * add an `onSelect` prop when RefinanceModalEvm is rebuilt.
 */
export const RateLine = ({ points, youId, bestId, chip = 60, orientation = "auto", ariaLabel, className = "" }: RateLineProps) => {
  if (points.length === 0) return null;
  const label = ariaLabel ?? describeRateLine(points, bestId, youId);

  return (
    <div role="img" aria-label={label} className={className}>
      {orientation !== "down" && (
        <div className={orientation === "auto" ? "tablet:block hidden" : ""}>
          <Across points={points} youId={youId} bestId={bestId} chip={chip} />
        </div>
      )}
      {orientation !== "across" && (
        <div className={orientation === "auto" ? "tablet:hidden" : ""}>
          <Down points={points} youId={youId} bestId={bestId} />
        </div>
      )}
    </div>
  );
};
