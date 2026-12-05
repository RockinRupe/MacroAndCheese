import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type OneRepMaxEntry, type TrackedLift } from '../api.js';
import {
  displayWeight,
  friendlyDate,
  nextMilestone,
  storeWeight,
  todayStr,
  weightLabel,
  type MilestoneStatus,
  type UnitSystem,
} from '@shared/index.js';
import { ErrorNote, Spinner } from './Feedback.js';

/** "Bench Press", "Bench Press and Deadlift", "Back Squat, Bench Press and Deadlift". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Tested one-rep maxes and the milestones they unlock.
 *
 * Thresholds are quoted in pounds whatever the unit setting, because that is what they
 * are: the 1,000 lb club is a name, not a measurement, and "three plates" counts 45 lb
 * plates. Everything the owner lifted is shown in their own units.
 */
export function OneRepMax({ units }: { units: UnitSystem }) {
  const qc = useQueryClient();
  const unit = weightLabel(units);

  const state = useQuery({ queryKey: ['one-rep-max'], queryFn: api.oneRepMax });

  const [liftId, setLiftId] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [date, setDate] = useState(todayStr());
  const [celebrating, setCelebrating] = useState<MilestoneStatus[]>([]);
  /** The recorded max being corrected, or null when the form records a new one. */
  const [editing, setEditing] = useState<OneRepMaxEntry | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  function startEdit(entry: OneRepMaxEntry) {
    setEditing(entry);
    setLiftId(entry.exercise_id);
    setValue(String(displayWeight(entry.weight_kg, units)));
    setDate(entry.tested_on);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function stopEdit() {
    setEditing(null);
    setValue('');
    setDate(todayStr());
  }

  const save = useMutation({
    mutationFn: () => {
      const weight_kg = storeWeight(Number(value), units);
      return editing
        ? api.updateOneRepMax(editing.id, { tested_on: date, weight_kg, note: editing.note })
        : api.saveOneRepMax({ exercise_id: liftId as number, tested_on: date, weight_kg });
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['one-rep-max'] });
      stopEdit();
      // The whole point of the feature: hitting a number that has a name should not
      // scroll past as another row in a list.
      if (r.unlocked.length > 0) setCelebrating(r.unlocked);
    },
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOneRepMax(id),
    onSuccess: (_r, id) => {
      void qc.invalidateQueries({ queryKey: ['one-rep-max'] });
      if (editing?.id === id) stopEdit();
    },
  });

  /** A max is a once-in-a-while number, so a stray tap on × asks before it goes. */
  function confirmDelete(entry: OneRepMaxEntry, liftName: string) {
    const when = friendlyDate(entry.tested_on);
    const what = `${displayWeight(entry.weight_kg, units)} ${unit}`;
    if (window.confirm(`Delete the ${liftName} max of ${what} from ${when}?`)) {
      remove.mutate(entry.id);
    }
  }

  if (state.isLoading) return <Spinner />;
  if (state.error) return <ErrorNote error={state.error} />;
  if (!state.data) return null;

  const { lifts, total_kg, milestones } = state.data;
  const lift = liftId ?? lifts[0]?.exercise.id ?? null;
  const achieved = milestones.filter((m) => m.achieved);
  const next = nextMilestone(milestones);
  const totalComplete = lifts
    .filter((l) => l.exercise.name !== 'Overhead Press')
    .every((l) => l.best);
  const valid = Number(value) > 0 && lift !== null;

  return (
    <>
      <div className="card">
        <div className="card-head">
          <h3>One-rep maxes</h3>
          {totalComplete && (
            <span className="entry-value">
              {Math.round(displayWeight(total_kg, units)).toLocaleString()} {unit} total
            </span>
          )}
        </div>

        {lifts.map((l) => (
          <LiftRow
            key={l.exercise.id}
            lift={l}
            units={units}
            editingId={editing?.id ?? null}
            onEdit={startEdit}
            onDelete={(entry) => confirmDelete(entry, l.exercise.name)}
          />
        ))}

        {!totalComplete && (
          <p className="entry-sub" style={{ margin: '10px 0 0' }}>
            A total needs squat, bench and deadlift. The press is tracked alongside but has
            never counted towards the club.
          </p>
        )}
      </div>

      <div className="card" ref={formRef}>
        <h2>{editing ? 'Edit max' : 'Record a max'}</h2>
        <div className="field">
          <label htmlFor="rm-lift">Lift</label>
          <select
            id="rm-lift"
            // The lift is fixed while editing: a max under the wrong lift is deleted and
            // recorded again rather than moved between histories.
            disabled={editing !== null}
            value={lift ?? ''}
            onChange={(e) => setLiftId(Number(e.target.value))}
          >
            {lifts.map((l) => (
              <option key={l.exercise.id} value={l.exercise.id}>
                {l.exercise.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="rm-value">Weight ({unit})</label>
            <input
              id="rm-value"
              type="number"
              inputMode="decimal"
              step="any"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="rm-date">Tested on</label>
            <input
              id="rm-date"
              type="date"
              value={date}
              max={todayStr()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
        <ErrorNote error={save.error} />
        {/* btn-row's side margin is for rows outside a card; inside one it would inset the
            button from the fields above it. */}
        <div className="btn-row" style={{ margin: 0 }}>
          {editing && (
            <button className="btn-ghost" onClick={stopEdit}>
              Cancel
            </button>
          )}
          <button
            className="btn-primary"
            disabled={!valid || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Saving…' : editing ? 'Update max' : 'Save max'}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Milestones</h3>
          <Link className="chip" to="/achievements">
            {achieved.length} of {milestones.length} ›
          </Link>
        </div>

        {achieved.length === 0 ? (
          <p className="entry-sub" style={{ margin: '0 0 10px' }}>
            Nothing unlocked yet. Record a max and the first one will not be far off.
          </p>
        ) : (
          <div className="chip-row">
            {achieved.map((m) => (
              <span key={m.milestone.id} className="badge" title={m.milestone.detail}>
                {m.milestone.label}
              </span>
            ))}
          </div>
        )}

        {next && (
          <div className="next-up">
            <div className="entry-name">Next: {next.milestone.label}</div>
            <div className="entry-sub">
              {next.remaining_lb} lb to go — {Math.round(next.current_lb)} of{' '}
              {next.milestone.threshold_lb} lb
            </div>
            <div className="bar strength" style={{ marginTop: 8 }}>
              <span
                style={{
                  width: `${Math.min(100, (next.current_lb / next.milestone.threshold_lb) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        <ClubProgress milestones={milestones} />

        <Link className="btn-ghost see-all" to="/achievements">
          See all achievements
        </Link>
      </div>

      {celebrating.length > 0 && (
        <Celebration unlocked={celebrating} onClose={() => setCelebrating([])} />
      )}
    </>
  );
}

/**
 * The totals, called out separately from "next up". A club is the thing people actually
 * chase, and it stays worth showing even when a plate milestone happens to be closer.
 */
function ClubProgress({ milestones }: { milestones: MilestoneStatus[] }) {
  const club = milestones
    .filter((m) => m.milestone.kind === 'total')
    .find((m) => !m.achieved);
  if (!club) return null;

  return (
    <div className="next-up">
      <div className="entry-name">{club.milestone.label}</div>
      {club.missing_lifts.length > 0 ? (
        <div className="entry-sub">
          Needs a max for {listOf(club.missing_lifts)} before a total counts.
        </div>
      ) : (
        <div className="entry-sub">
          {club.remaining_lb} lb to go — {Math.round(club.current_lb)} of{' '}
          {club.milestone.threshold_lb} lb
        </div>
      )}
      <div className="bar strength" style={{ marginTop: 8 }}>
        <span
          style={{
            width: `${Math.min(100, (club.current_lb / club.milestone.threshold_lb) * 100)}%`,
          }}
        />
      </div>
    </div>
  );
}

function LiftRow({
  lift,
  units,
  editingId,
  onEdit,
  onDelete,
}: {
  lift: TrackedLift;
  units: UnitSystem;
  editingId: number | null;
  onEdit: (entry: OneRepMaxEntry) => void;
  onDelete: (entry: OneRepMaxEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const unit = weightLabel(units);
  const { best, history } = lift;
  // The best is already the headline; "previous" is everything else, newest first.
  const previous = history.filter((h) => h.id !== best?.id);

  return (
    <div className="entry" style={{ display: 'block' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <div className="entry-name" style={{ flex: 1, fontWeight: 600 }}>
          {lift.exercise.name}
        </div>
        <div className="entry-value">
          {best ? (
            <>
              {displayWeight(best.weight_kg, units)}
              <span className="entry-sub"> {unit}</span>
            </>
          ) : (
            // Missing, not zero: a grey dash, never one at full value size.
            <span className="entry-sub">—</span>
          )}
        </div>
      </div>

      {best ? (
        <div className="entry-sub">
          {friendlyDate(best.tested_on)}
          {/* Always offered, even with a single max: it is also the way in to editing or
              deleting one. */}
          {' · '}
          <button
            className="btn-ghost"
            style={{ minHeight: 0, padding: 0, fontSize: 'inherit' }}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? 'done' : previous.length > 0 ? `${previous.length} earlier · edit` : 'edit'}
          </button>
        </div>
      ) : (
        <div className="entry-sub">No max recorded</div>
      )}

      {/* The whole history in date order, best marked where it falls — listing the best
          separately at the end put it out of sequence. */}
      {open &&
        history.map((h) => (
          <div className="entry" key={h.id} style={{ paddingLeft: 12 }}>
            <button
              className="entry-edit"
              aria-label={`Edit ${lift.exercise.name} max from ${h.tested_on}`}
              onClick={() => onEdit(h)}
            >
              <span className="entry-sub">
                {friendlyDate(h.tested_on)}
                {h.id === best?.id ? ' · best' : ''}
                {h.id === editingId ? ' · editing' : ''}
              </span>
            </button>
            <div className="entry-sub">
              {displayWeight(h.weight_kg, units)} {unit}
            </div>
            <button
              className="btn-danger"
              aria-label={`Delete ${lift.exercise.name} max from ${h.tested_on}`}
              onClick={() => onDelete(h)}
            >
              ×
            </button>
          </div>
        ))}
    </div>
  );
}

/**
 * The announcement. Deliberately a full-screen interruption that has to be dismissed:
 * a toast slides past while you are still holding your phone in a chalky hand, and this
 * is the one event in the app worth stopping for.
 */
function Celebration({
  unlocked,
  onClose,
}: {
  unlocked: MilestoneStatus[];
  onClose: () => void;
}) {
  const headline = unlocked[0] as MilestoneStatus;
  const rest = unlocked.slice(1);

  return (
    <div className="celebrate" role="dialog" aria-modal="true" aria-label="Milestone unlocked">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <i key={i} style={{ '--i': i } as React.CSSProperties} />
        ))}
      </div>

      <div className="celebrate-card">
        {/* The milestone's name is the headline; "unlocked" follows it as the news, not
            as a kicker label above it. */}
        <h2 className="celebrate-title">{headline.milestone.label}</h2>
        <div className="celebrate-detail">{headline.milestone.detail}</div>
        <div className="celebrate-kicker">Milestone unlocked</div>

        {rest.length > 0 && (
          <div className="celebrate-also">
            and {rest.map((m) => m.milestone.label).join(', ')}
          </div>
        )}

        <button className="btn-primary" style={{ width: '100%', marginTop: 18 }} onClick={onClose}>
          Nice
        </button>
      </div>
    </div>
  );
}
