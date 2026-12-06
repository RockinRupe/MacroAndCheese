import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import {
  POWERLIFTING_THREE,
  shortDate,
  type MilestoneStatus,
  type VolumeGoal,
} from '@shared/index.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

/** "Bench Press", "Bench Press and Deadlift", "Back Squat, Bench Press and Deadlift". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The groups, in the order the Body page lists the lifts: clubs first, then each lift. */
const GROUPS: { title: string; note?: string; match: (m: MilestoneStatus) => boolean }[] = [
  {
    title: 'Clubs',
    note: 'Your best squat, bench and deadlift added together. Past 1,000 lb, a new club every 100.',
    match: (m) => m.milestone.kind === 'total',
  },
  ...[...POWERLIFTING_THREE, 'Overhead Press'].map((lift) => ({
    title: lift,
    match: (m: MilestoneStatus) => m.milestone.lift === lift,
  })),
];

/**
 * Every milestone, unlocked or not, with what it takes.
 *
 * The Body page only shows the badges already earned and the single closest next one, so
 * "1 of 14" left the other thirteen a mystery. This is the full list. Thresholds are in
 * pounds whatever the unit setting — they are names ("three plates"), not measurements.
 */
export default function Achievements() {
  const state = useQuery({ queryKey: ['one-rep-max'], queryFn: api.oneRepMax });
  const milestones = state.data?.milestones ?? [];
  const achieved = milestones.filter((m) => m.achieved).length;

  return (
    <>
      <header className="topbar">
        <h1>Achievements</h1>
        <Link className="btn-ghost" to="/body">
          Record a max
        </Link>
      </header>

      {state.isLoading && <Spinner />}
      <ErrorNote error={state.error} />

      {state.data && (
        <>
          <div className="card">
            <div className="figure-head" style={{ marginBottom: 10 }}>
              <div>
                <div className="figure-big">
                  {achieved}
                  <span className="figure-sub"> of {milestones.length}</span>
                </div>
                <div className="figure-sub">unlocked</div>
              </div>
            </div>
            <div className="bar strength">
              <span style={{ width: `${(achieved / Math.max(1, milestones.length)) * 100}%` }} />
            </div>
            <p className="entry-sub" style={{ margin: '10px 0 0' }}>
              Earned from your one-rep maxes on the Body tab. Plates are 45 lb a side on a 45 lb
              bar, so two plates is 225.
            </p>
          </div>

          <VolumeCard goal={state.data.volume} />

          {GROUPS.map((g) => {
            const items = milestones.filter(g.match);
            if (items.length === 0) return null;
            return (
              <div className="card" key={g.title}>
                <div className="card-head">
                  <h3>{g.title}</h3>
                  <span className="chip">
                    {items.filter((m) => m.achieved).length} of {items.length}
                  </span>
                </div>
                {g.note && (
                  <p className="entry-sub" style={{ margin: '-4px 0 6px' }}>
                    {g.note}
                  </p>
                )}
                {items.map((m) => (
                  <MilestoneRow key={m.milestone.id} status={m} />
                ))}
              </div>
            );
          })}
        </>
      )}
    </>
  );
}

function MilestoneRow({ status }: { status: MilestoneStatus }) {
  const { milestone: m, achieved } = status;
  const pct = Math.min(100, (status.current_lb / m.threshold_lb) * 100);

  return (
    <div className={`entry achievement${achieved ? ' is-achieved' : ''}`}>
      <span className="achievement-mark" aria-hidden="true">
        {achieved ? '✓' : ''}
      </span>
      <div className="entry-main">
        <div className="entry-name">{m.label}</div>
        <div className="entry-sub">
          {achieved
            ? status.achieved_on
              ? `Unlocked ${shortDate(status.achieved_on)}`
              : 'Unlocked'
            : status.missing_lifts.length > 0
              ? `Needs a max for ${listOf(status.missing_lifts)}`
              : `${status.remaining_lb} lb to go · at ${Math.round(status.current_lb)} lb`}
        </div>
        {!achieved && (
          <div className="bar strength" style={{ marginTop: 6 }}>
            <span style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <div className="entry-value">{m.threshold_lb.toLocaleString()} lb</div>
    </div>
  );
}

const lb = (n: number) => `${Math.round(n).toLocaleString()} lb`;

/**
 * Lifetime volume as one goal that keeps moving rather than a row of badges: it never runs
 * out, so listing steps would mean an endless list. The bar fills from the last step
 * passed to the next one, so it restarts at each 500,000 instead of crawling towards a
 * goal a million pounds away.
 */
function VolumeCard({ goal }: { goal: VolumeGoal }) {
  const span = goal.next_lb - goal.last_lb;
  const pct = Math.min(100, Math.max(0, ((goal.current_lb - goal.last_lb) / span) * 100));

  return (
    <div className="card">
      <div className="card-head">
        <h3>Total weight lifted</h3>
        {goal.passed > 0 && <span className="chip">{goal.passed} passed</span>}
      </div>
      <div className="figure-head" style={{ marginBottom: 10 }}>
        <div>
          <div className="figure-big">
            {Math.round(goal.current_lb).toLocaleString()}
            <span className="figure-sub"> lb</span>
          </div>
          <div className="figure-sub">lifted so far</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="figure-big" style={{ fontSize: 20 }}>
            {goal.next_lb.toLocaleString()}
          </div>
          <div className="figure-sub">next goal</div>
        </div>
      </div>
      <div className="bar strength">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="entry-sub" style={{ margin: '10px 0 0' }}>
        {lb(goal.remaining_lb)} to go.
        {goal.last_on
          ? ` Passed ${lb(goal.last_lb)} on ${shortDate(goal.last_on)}.`
          : ' Every working set counts: weight × reps, warm-ups left out.'}
      </p>
    </div>
  );
}
