/**
 * Quiet checks of how a game was played, from the pointer and key data sent with it.
 * A game that fails one is saved with the reason but left off the
 * leaderboard; the player is not told. Every check needs a pattern across
 * most of a game's picks, so an odd tap or a quirky device does not trip it.
 */

export interface RoundInput {
  pick: number | null;
  tap?: PointerTap | null;
  keyboard?: boolean;
  keys?: number[];
  trail?: number[];
}

/** Checks need at least this many examples in a game to say anything */
const MIN_EXAMPLES = 5;
/** ...and this share of them to look automated */
const MOSTLY = 0.8;

/** Taps this close to a circle's exact center, in thousandths of its radius */
const CENTER_RADIUS = 30;
/** A real press lasts longer than this; automation often releases at once */
const MIN_HOLD_MS = 20;
/** Moves longer than this, in thousandths of the grid, are checked for a path */
const MIN_TRAVEL = 150;
/** A path this close to a straight line is drawn, not moved by a hand */
const MAX_STRAIGHTNESS = 0.995;

/** One key can't be let go and pressed again faster than this */
const MIN_SAME_KEY_MS = 40;
/** Nobody reliably presses an arrow and then picks this fast */
const MIN_KEY_TO_PICK_MS = 15;
/** Steady timing needs more examples than other checks, since a few can agree by luck */
const MIN_STEADY_EXAMPLES = 10;
/** Times this close to the median, as a share of it, count as the same; people vary far more */
const STEADY_SHARE = 0.05;
/** ...or this close in milliseconds, for very short times */
const STEADY_MS = 2;

type Point = { x: number; y: number };

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const mostly = (matches: number, examples: number) =>
  examples >= MIN_EXAMPLES && matches / examples >= MOSTLY;

/** Most of these times are nearly the same, as if from a fixed delay */
const isSteady = (times: number[]) => {
  if (times.length < MIN_STEADY_EXAMPLES) return false;
  const median = times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)]!;
  const tolerance = Math.max(STEADY_MS, median * STEADY_SHARE);
  const same = times.filter((t) => Math.abs(t - median) <= tolerance).length;
  return mostly(same, times.length);
};

/**
 * Checks of arrow key timing. Two different arrows pressed together are fine
 * (a diagonal move), and so is moving before having seen the grid.
 */
const keyFlags = (rounds: (RoundInput & { ms: number })[]): string[] => {
  /** From the round appearing to its first press */
  const firstPresses: number[] = [];
  const gaps: number[] = [];
  const sameKeyGaps: number[] = [];
  const keyToPick: number[] = [];
  let outOfOrder = false;

  for (const { keys = [], keyboard, pick, ms } of rounds) {
    if (!keys.length) continue;
    firstPresses.push(keys[0]!);
    for (let i = 2; i < keys.length; i += 2) {
      const gap = keys[i]! - keys[i - 2]!;
      if (gap < 0) outOfOrder = true;
      gaps.push(gap);
      if (keys[i + 1] === keys[i - 1]) sameKeyGaps.push(gap);
    }
    const last = ms - keys.at(-2)!;
    if (last < 0) outOfOrder = true;
    if (keyboard && pick !== null) keyToPick.push(last);
  }

  const under = (times: number[], limit: number) =>
    mostly(times.filter((t) => t < limit).length, times.length);

  const flags: string[] = [];
  if (
    outOfOrder ||
    under(sameKeyGaps, MIN_SAME_KEY_MS) ||
    under(keyToPick, MIN_KEY_TO_PICK_MS)
  ) {
    flags.push("impossible-keys");
  }
  if ([firstPresses, gaps, keyToPick].some(isSteady)) {
    flags.push("steady-keys");
  }
  return flags;
};

/** Trail samples made before the pick, as points */
const pathBefore = (trail: number[], pickMs: number): Point[] => {
  const points: Point[] = [];
  for (let i = 0; i + 2 < trail.length; i += 3) {
    if (trail[i]! > pickMs) break;
    points.push({ x: trail[i + 1]!, y: trail[i + 2]! });
  }
  return points;
};

export const inputFlags = (
  rounds: (RoundInput & { ms: number })[],
): string[] => {
  const flags: string[] = [];
  const picks = rounds.filter((r) => r.pick !== null);
  const taps = picks.flatMap((r) => (r.tap ? [r.tap] : []));

  // Nothing says how any circle was picked, as in a forged request. Keyboard
  // games say so, and are listed: the admin page can filter for them instead.
  if (
    picks.length >= MIN_EXAMPLES &&
    picks.every((r) => !r.tap && !r.keyboard)
  ) {
    flags.push("no-pointer");
  }

  // A pointer pick always lands on the circle it picked
  if (taps.some((t) => Math.abs(t.cx) > 1100 || Math.abs(t.cy) > 1100)) {
    flags.push("tap-outside-circle");
  }

  // Automation clicks an element's exact center; people scatter
  const centered = taps.filter(
    (t) => Math.hypot(t.cx, t.cy) <= CENTER_RADIUS,
  ).length;
  if (mostly(centered, taps.length)) flags.push("centered-taps");

  // A finger or button stays down for a while; automation often lets go at once
  const timed = taps.filter((t) => t.hold !== null);
  const instant = timed.filter((t) => t.hold! < MIN_HOLD_MS).length;
  if (mostly(instant, timed.length)) flags.push("instant-release");

  // A mouse has to travel between circles, along a path that is never quite straight
  let teleports = 0;
  let travels = 0;
  let straight = 0;
  let paths = 0;
  rounds.forEach((r, i) => {
    const previous = rounds[i - 1]?.tap;
    if (r.tap?.type !== "mouse" || previous?.type !== "mouse" || !r.trail) {
      return;
    }
    if (distance(previous, r.tap) < MIN_TRAVEL) return;

    const path = [previous, ...pathBefore(r.trail, r.ms), r.tap];
    travels++;
    // Only the start and end: the pointer jumped there
    if (path.length <= 3) {
      teleports++;
      return;
    }
    const length = path
      .slice(1)
      .reduce((sum, point, j) => sum + distance(path[j]!, point), 0);
    paths++;
    if (distance(previous, r.tap) / length > MAX_STRAIGHTNESS) straight++;
  });
  if (mostly(teleports, travels)) flags.push("teleporting-pointer");
  if (mostly(straight, paths)) flags.push("straight-paths");

  flags.push(...keyFlags(rounds));

  return flags;
};
