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

const total = (threshold_lb: number, label: string): Milestone => ({
  id: `total-${threshold_lb}`,
  kind: 'total',
  lift: null,
  threshold_lb,
  label,
  detail: 'Squat + bench + deadlift',
});

/**
 * Ordered hardest-last within each group. Plate counts assume a 45 lb bar and 45 lb
 * plates, so "two plates" is 225: the way every gym says it.
 */
export const MILESTONES: Milestone[] = [
  total(1000, '1,000 lb club'),
  total(1200, '1,200 lb club'),
  total(1500, '1,500 lb club'),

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
}

/**
 * Every milestone with where the lifter stands against it.
 *
 * `best` is best-ever per lift, not most recent, so a milestone is a thing that happened
 * and cannot be taken back by a bad day months later.
 */
export function milestoneStatus(best: BestByLift): MilestoneStatus[] {
  const missing = missingFromTotal(best);
  return MILESTONES.map((m) => {
    const isTotal = m.kind === 'total';
    const kg = isTotal ? totalKg(best) : (best[m.lift as string] ?? 0);
    const current_lb = kgToLb(kg);
    const missing_lifts = isTotal ? missing : [];
    return {
      milestone: m,
      achieved: current_lb >= m.threshold_lb && missing_lifts.length === 0,
      current_lb,
      remaining_lb: Math.max(0, Math.round((m.threshold_lb - current_lb) * 10) / 10),
      missing_lifts,
    };
  });
}

/**
 * The next thing to chase: the closest unachieved milestone by pounds remaining. A total
 * still waiting on a lift nobody has recorded is skipped — its pounds-to-go is not the
 * real obstacle, so it would otherwise sit at the top of the list claiming 0 lb to go.
 * Null once every one of them is done.
 */
export function nextMilestone(statuses: MilestoneStatus[]): MilestoneStatus | null {
  return statuses
    .filter((s) => !s.achieved && s.missing_lifts.length === 0)
    .reduce<MilestoneStatus | null>(
      (closest, s) => (closest === null || s.remaining_lb < closest.remaining_lb ? s : closest),
      null,
    );
}
