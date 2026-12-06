/**
 * Strength milestones — the named numbers a lifter is actually chasing.
 *
 * Shared rather than server-side so the web app can show progress towards the next one
 * without a round trip, and so the two cannot disagree about whether a lift counts.
 *
 * Thresholds are in POUNDS, which is not a lapse in the metric storage rule. These are
 * imperial by origin: the 1,000 lb club is a proper noun, and "three plates" means three
 * 45 lb plates a side. Converting them to kg would turn 315 into 142.882 and lose the
 * thing being named. Storage stays kg; the comparison converts at the edge, like display.
 *
 * Comparing in pounds also sidesteps a rounding trap. A total is three maxes that were
 * each typed in pounds and stored as kg rounded to the milligram, so summing them in kg
 * can land a gram or two under a kg threshold while the screen reads exactly 1000 lb.
 * `kgToLb` rounds to a tenth of a pound, which is coarser than that error, so a total
 * that displays as 1000 compares as 1000.
 */

import { kgToLb } from './units.js';

export interface Milestone {
  id: string;
  /** What it is called out loud. */
  label: string;
  /** The one-line "what this is" shown under the label. */
  detail: string;
  kind: 'total' | 'lift';
  /** Canonical library name of the lift, or null for a total. */
  lift: string | null;
  threshold_lb: number;
}

/**
 * The three lifts that make a total. Names match `exercises.name` exactly — the library's
 * canonical spelling, the same strings `005_one_rep_max.sql` flags.
 */
export const POWERLIFTING_THREE = ['Back Squat', 'Bench Press', 'Deadlift'];

const lift = (
  id: string,
  name: string,
  threshold_lb: number,
  label: string,
): Milestone => ({ id, kind: 'lift', lift: name, threshold_lb, label, detail: `${threshold_lb} lb` });

const total = (threshold_lb: number): Milestone => ({
  id: `total-${threshold_lb}`,
  kind: 'total',
  lift: null,
  threshold_lb,
  label: `${threshold_lb.toLocaleString('en-US')} lb club`,
  detail: 'Squat + bench + deadlift',
});

/** The fixed clubs. Past the last one they carry on every `CLUB_STEP_LB`, without end. */
const CLUBS_LB = [600, 800, 1000];
export const CLUB_STEP_LB = 100;

/**
 * Ordered hardest-last within each group. Plate counts assume a 45 lb bar and 45 lb
 * plates, so "two plates" is 225: the way every gym says it.
 */
export const MILESTONES: Milestone[] = [
  ...CLUBS_LB.map(total),

  lift('squat-225', 'Back Squat', 225, 'Two plate squat'),
  lift('squat-315', 'Back Squat', 315, 'Three plate squat'),
  lift('squat-405', 'Back Squat', 405, 'Four plate squat'),

  lift('bench-135', 'Bench Press', 135, 'One plate bench'),
  lift('bench-225', 'Bench Press', 225, 'Two plate bench'),
  lift('bench-315', 'Bench Press', 315, 'Three plate bench'),

  lift('deadlift-315', 'Deadlift', 315, 'Three plate deadlift'),
  lift('deadlift-405', 'Deadlift', 405, 'Four plate deadlift'),
  lift('deadlift-495', 'Deadlift', 495, 'Five plate deadlift'),

  lift('press-135', 'Overhead Press', 135, 'One plate press'),
  lift('press-185', 'Overhead Press', 185, '185 lb press'),
];

/** Best recorded max per lift, keyed by exercise name, in kg. */
export type BestByLift = Record<string, number>;

/** Squat + bench + deadlift, in kg, counting a lift with nothing recorded as zero. */
export function totalKg(best: BestByLift): number {
  return POWERLIFTING_THREE.reduce((sum, name) => sum + (best[name] ?? 0), 0);
}

/**
 * The three lifts with no max recorded yet. A total is only a total once all three are in:
 * a 500 squat and a 600 deadlift add up to 1,100 but are not a 1,000 lb club, because
 * nobody has benched yet. Withholding the badge is the honest way round — it arrives the
 * day the third number does, rather than having to be taken back.
 */
export function missingFromTotal(best: BestByLift): string[] {
  return POWERLIFTING_THREE.filter((name) => !best[name]);
}

export interface MilestoneStatus {
  milestone: Milestone;
  achieved: boolean;
  /** Where the lifter stands against this threshold, in pounds. */
  current_lb: number;
  /** Pounds still to go; 0 once achieved. */
  remaining_lb: number;
  /**
   * For a total, the lifts still missing a recorded max. Non-empty means the weight is
   * not the thing standing in the way, so the UI can say "add a bench max" rather than
   * showing a pounds-to-go figure that is already satisfied.
   */
  missing_lifts: string[];
  /** The day it was first reached, 'YYYY-MM-DD'; null while still locked. */
  achieved_on: string | null;
}

/**
 * The clubs past 1,000: each one already passed, plus the next. They never run out, so
 * only the next is shown as a goal — listing 1,100 to 2,000 to someone working towards
 * 1,000 makes the page read as how far off they are, not how far they have come. None
 * until the 1,000 lb club is in, and none while a lift is missing, for the same reason a
 * total needs all three lifts.
 */
function clubsPast(best: BestByLift): Milestone[] {
  const top = CLUBS_LB[CLUBS_LB.length - 1] as number;
  const lb = kgToLb(totalKg(best));
  if (missingFromTotal(best).length > 0 || lb < top) return [];
  const clubs: Milestone[] = [];
  for (let t = top + CLUB_STEP_LB; t <= lb + CLUB_STEP_LB; t += CLUB_STEP_LB) clubs.push(total(t));
  return clubs;
}

/**
 * Every milestone with where the lifter stands against it — every one that is shown, that
 * is: the clubs past 1,000 appear one at a time (see `clubsPast`), so counts, the next goal
 * and the full list all agree on what exists yet.
 *
 * `best` is best-ever per lift, not most recent, so a milestone is a thing that happened
 * and cannot be taken back by a bad day months later.
 */
export function milestoneStatus(
  best: BestByLift,
  dates: Record<string, string> = {},
): MilestoneStatus[] {
  const missing = missingFromTotal(best);
  // Clubs first, the higher ones straight after 1,000, then the lifts.
  const shown = [
    ...MILESTONES.filter((m) => m.kind === 'total'),
    ...clubsPast(best),
    ...MILESTONES.filter((m) => m.kind === 'lift'),
  ];
  return shown.map((m) => {
    const isTotal = m.kind === 'total';
    const kg = isTotal ? totalKg(best) : (best[m.lift as string] ?? 0);
    const current_lb = kgToLb(kg);
    const missing_lifts = isTotal ? missing : [];
    const achieved = current_lb >= m.threshold_lb && missing_lifts.length === 0;
    return {
      milestone: m,
      achieved,
      achieved_on: achieved ? (dates[m.id] ?? null) : null,
      current_lb,
      remaining_lb: Math.max(0, Math.round((m.threshold_lb - current_lb) * 10) / 10),
      missing_lifts,
    };
  });
}

/** One recorded max, as `milestoneDates` needs it: which lift, when, how heavy. */
export interface MaxEntry {
  lift: string;
  tested_on: string;
  weight_kg: number;
}

/**
 * The day each milestone was first reached, replayed from the full history of maxes.
 *
 * Walks the days in order keeping a best-so-far per lift, so a total is dated by the day
 * its third lift went in — the day it actually became a total — and a later, lighter
 * attempt never moves a date. Days are processed whole: two maxes on one day count
 * together, whatever order they were typed in.
 */
export function milestoneDates(entries: MaxEntry[]): Record<string, string> {
  const days = [...new Set(entries.map((e) => e.tested_on))].sort();
  const best: BestByLift = {};
  const dates: Record<string, string> = {};
  for (const day of days) {
    for (const e of entries) {
      if (e.tested_on === day && e.weight_kg > (best[e.lift] ?? 0)) best[e.lift] = e.weight_kg;
    }
    for (const s of milestoneStatus(best)) {
      if (s.achieved && !dates[s.milestone.id]) dates[s.milestone.id] = day;
    }
  }
  return dates;
}

/**
 * The next thing to chase: the closest unachieved milestone by pounds remaining. A total
 * still waiting on a lift nobody has recorded is skipped — its pounds-to-go is not the
 * real obstacle, so it would otherwise sit at the top of the list claiming 0 lb to go.
 * Null only while no total exists yet and every lift milestone is done: once there is a
 * total, the clubs past 1,000 mean there is always another.
 */
export function nextMilestone(statuses: MilestoneStatus[]): MilestoneStatus | null {
  return statuses
    .filter((s) => !s.achieved && s.missing_lifts.length === 0)
    .reduce<MilestoneStatus | null>(
      (closest, s) => (closest === null || s.remaining_lb < closest.remaining_lb ? s : closest),
      null,
    );
}

/**
 * Lifetime volume: every working set's weight × reps, added up across all training.
 *
 * Unlike the plate milestones this never runs out, so it is not a list of badges but one
 * goal that moves: 500,000 lb, then 1,000,000, then 1,500,000, for as long as you keep
 * lifting. Half a million is a few months of steady training: often enough to see the goal
 * move, rarely enough that passing one means something.
 * Steps are in pounds for the same reason the plate milestones are — the round numbers
 * worth chasing are the ones that read as round on screen.
 */
export const VOLUME_STEP_LB = 500_000;

export interface VolumeGoal {
  /** Everything lifted so far, in pounds. */
  current_lb: number;
  /** How many steps have been passed: 2 means 1,000,000 lb is behind you. */
  passed: number;
  /** The last step passed, in pounds; 0 before the first. */
  last_lb: number;
  /** The day the last step was passed; null before the first. */
  last_on: string | null;
  /** The goal being chased now. */
  next_lb: number;
  remaining_lb: number;
}

/** `days` is volume per training day in kg, in any order; days with no working sets may be omitted. */
export function volumeGoal(days: { performed_on: string; volume_kg: number }[]): VolumeGoal {
  const ordered = [...days].sort((a, b) => a.performed_on.localeCompare(b.performed_on));
  let total_kg = 0;
  let last_on: string | null = null;
  let passed = 0;
  for (const d of ordered) {
    total_kg += d.volume_kg;
    const now = Math.floor(kgToLb(total_kg) / VOLUME_STEP_LB);
    if (now > passed) {
      passed = now;
      last_on = d.performed_on;
    }
  }
  const current_lb = kgToLb(total_kg);
  const next_lb = (passed + 1) * VOLUME_STEP_LB;
  return {
    current_lb,
    passed,
    last_lb: passed * VOLUME_STEP_LB,
    last_on,
    next_lb,
    remaining_lb: Math.round((next_lb - current_lb) * 10) / 10,
  };
}
