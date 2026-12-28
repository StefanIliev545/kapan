/**
 * Layout for the rate line, the redesign's signature element (docs/redesign/HANDOFF.md, rule 4 and
 * "Components to build"): protocols sit on a line at the position of their rate, and the gold
 * stretch between "you" and "best" is the saving.
 *
 * Pure geometry, no React: components/app-ui/RateLine.tsx draws what these return.
 * Ported from across() and down() in docs/redesign/screens/refinance.html.
 */

export interface RatePoint {
  /** Stable key, e.g. protocol id */
  id: string;
  /** Shown under or next to the rate, e.g. "Venus" */
  name: string;
  /** Rate in percent, e.g. 3.94 */
  rate: number;
  /** Logo URL */
  icon?: string;
  /** Second line of the label, e.g. "Cheapest on Arbitrum". Defaults to the name on the horizontal line. */
  caption?: string;
}

export type RateRole = "you" | "best" | undefined;

export interface AcrossPoint extends RatePoint {
  role: RateRole;
  /** Horizontal position, percent of the line's width */
  x: number;
  /** Label sits above the line (true) or below it */
  labelAbove: boolean;
  /** Vertical nudge of the circle in px, used when two rates nearly coincide */
  dy: number;
  /** Circle diameter in px */
  size: number;
}

export interface AcrossLayout {
  points: AcrossPoint[];
  /** The gold stretch between you and best, percent of the width. Null when there is no saving to show. */
  gap: { left: number; width: number } | null;
}

/** Share of the rate range left empty at both ends of the line */
const END_PADDING = 0.17;
/** Closer than this (percent of width): labels go on opposite sides of the line */
const LABEL_CLASH = 9;
/** Closer than this: the circles are nudged apart as well */
const CIRCLE_CLASH = 5;

const roleOf = (id: string, bestId?: string, youId?: string): RateRole => {
  // When you already have the best rate the point is "you": the headline says so, not the colour
  if (id === youId) return "you";
  if (id === bestId) return "best";
  return undefined;
};

/**
 * Horizontal line, 760px and up.
 * @param chip diameter of the "you" and "best" circles; the others are 12px smaller
 */
export function layoutAcross(list: RatePoint[], bestId?: string, youId?: string, chip = 60): AcrossLayout {
  const sorted = list.filter(p => Number.isFinite(p.rate)).sort((a, b) => a.rate - b.rate);
  if (sorted.length === 0) return { points: [], gap: null };

  const lowest = sorted[0].rate;
  const highest = sorted[sorted.length - 1].rate;
  const spread = highest - lowest;
  const lo = lowest - spread * END_PADDING;
  const hi = highest + spread * END_PADDING;
  // All rates equal (or one point): there is no range to place them on, so centre them
  const x = (rate: number) => (spread > 0 ? ((rate - lo) / (hi - lo)) * 100 : 50);

  const points: AcrossPoint[] = [];
  for (const p of sorted) {
    const prev = points[points.length - 1];
    const role = roleOf(p.id, bestId, youId);
    const px = x(p.rate);
    const near = !!prev && px - prev.x < LABEL_CLASH;
    const point: AcrossPoint = {
      ...p,
      role,
      x: px,
      labelAbove: !(near && prev.labelAbove),
      dy: 0,
      size: role ? chip : chip - 12,
    };
    if (near && px - prev.x < CIRCLE_CLASH) {
      prev.dy = -chip * 0.42;
      point.dy = chip * 0.42;
    }
    points.push(point);
  }

  const best = points.find(p => p.id === bestId);
  const you = points.find(p => p.id === youId);
  const gap =
    best && you && best.id !== you.id && best.x !== you.x
      ? { left: Math.min(best.x, you.x), width: Math.abs(best.x - you.x) }
      : null;

  return { points, gap };
}

export interface DownRow extends RatePoint {
  role: RateRole;
  /** Top of the row in px */
  y: number;
  /** Circle diameter in px */
  size: number;
}

export interface DownLayout {
  rows: DownRow[];
  /** Total height in px */
  height: number;
  /** The gold stretch, in px from the top. Null when there is no saving to show. */
  gap: { top: number; height: number } | null;
}

export const DOWN_ROW_HEIGHT = 52;
/** Height the rate range is spread over before rows are pushed apart */
const DOWN_RANGE = 150;

/**
 * Vertical line for phones: cheapest at the top, rows at least `minGap` apart.
 */
export function layoutDown(list: RatePoint[], bestId?: string, youId?: string, minGap = 56): DownLayout {
  const sorted = list.filter(p => Number.isFinite(p.rate)).sort((a, b) => a.rate - b.rate);
  if (sorted.length === 0) return { rows: [], height: 0, gap: null };

  const lowest = sorted[0].rate;
  const spread = sorted[sorted.length - 1].rate - lowest || 1;
  let y = -minGap;
  const rows: DownRow[] = sorted.map(p => {
    y = Math.max(((p.rate - lowest) / spread) * DOWN_RANGE, y + minGap);
    const role = roleOf(p.id, bestId, youId);
    return { ...p, role, y, size: role ? 48 : 38 };
  });

  const best = rows.find(p => p.id === bestId);
  const you = rows.find(p => p.id === youId);
  const gap =
    best && you && best.id !== you.id
      ? { top: Math.min(best.y, you.y) + DOWN_ROW_HEIGHT / 2, height: Math.abs(best.y - you.y) }
      : null;

  return { rows, height: y + DOWN_ROW_HEIGHT, gap };
}

/** Text version of the line for screen readers: "You pay 4.95 percent on Morpho. Venus charges 3.94 percent." */
export function describeRateLine(list: RatePoint[], bestId?: string, youId?: string): string {
  const fmt = (rate: number) => `${rate.toFixed(2)} percent`;
  const you = list.find(p => p.id === youId);
  const parts: string[] = [];
  if (you) parts.push(`You pay ${fmt(you.rate)} on ${you.name}.`);
  for (const p of [...list].sort((a, b) => a.rate - b.rate)) {
    if (p.id === youId) continue;
    parts.push(`${p.name} charges ${fmt(p.rate)}${p.id === bestId ? ", the lowest" : ""}.`);
  }
  return parts.join(" ");
}
