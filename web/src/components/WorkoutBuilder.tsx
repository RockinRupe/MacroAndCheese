import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Exercise, type ExerciseHistory, type PlannedLift } from '../api.js';
import {
  DEFAULT_TARGET_REPS,
  DEFAULT_TARGET_SETS,
  displayWeight,
  friendlyDate,
  storeWeight,
  weightLabel,
  type UnitSystem,
} from '@shared/index.js';
import { ErrorNote, Spinner } from './Feedback.js';
import { ExerciseDemo } from './ExerciseDemo.js';
import { EXERCISE_DEMOS } from '../exerciseDemos.js';
import { targetLabel } from '../format.js';

/** A planned split day to start from. Weights in `exercises` are kg, as everywhere in state. */
export interface Seed {
  dayId: number;
  dayName: string;
  exercises: PlannedLift[];
}

/**
 * One set as it is being logged. A planned session starts with none of these: the plan is a
 * list of sets to tap as you start them, not a pre-filled log, so what gets saved is what was
 * actually done, in the order it was done.
 *
 * `reps` and `weight` stay strings, and `weight` stays in the owner's display unit, because
 * these are live inputs — a cleared field or a half-typed "22." is not a number yet. Both
 * convert once, on save, which keeps this the only place a typed weight becomes kg.
 *
 * `key` is a stable React identity across edits and removals; `position` is the array index at
 * save time, so the stored order is the tap order.
 */
interface Row {
  key: number;
  exercise_id: number;
  reps: string;
  weight: string;
  is_warmup: 0 | 1;
}

/** Monotonic per page load, and bumped past any restored draft's keys. Equality only. */
let nextKey = 1;

/**
 * The session in progress, kept in localStorage on every edit so it survives switching tabs
 * (which unmounts Train) and iOS reloading the PWA after it has sat in the background between
 * sets. One draft at a time, for one date. It is only ever the unsaved form: nothing in it is
 * converted yet, and saving the workout or cancelling it clears it.
 */
export interface Draft {
  date: string;
  seed?: Seed;
  name: string;
  picked: Exercise[];
  rows: Row[];
}

const DRAFT_KEY = 'mac.workoutDraft';

/** Storage can throw (private mode, blocked site data); a missing draft is the safe answer. */
export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (typeof d?.date !== 'string' || !Array.isArray(d.picked) || !Array.isArray(d.rows)) {
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

function saveDraft(d: Draft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    // Full or blocked: the session still works, it just won't survive leaving the tab.
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to do.
  }
}

const rowValid = (r: Row): boolean =>
  Number(r.reps) > 0 && r.weight !== '' && Number(r.weight) >= 0;

/**
 * What a tapped set starts out holding. Working set N of today is filled from working set N of
 * last session, so anyone who ramps or drops weight across sets gets their real numbers back
 * rather than N copies of the top set; warmups are skipped because they are not part of the
 * plan's count. Falls back to last session's final working set (an extra set beyond the plan),
 * then to the plan's target reps with no weight, then to blank — there is nothing honest to
 * prefill for a lift never done before, and a 0 kg row would log a real set.
 */
function prefill(
  index: number,
  units: UnitSystem,
  last: ExerciseHistory['last'],
  target?: PlannedLift,
): { reps: string; weight: string } {
  const working = last?.sets.filter((s) => !s.is_warmup) ?? [];
  const from = working[index] ?? working[working.length - 1];
  if (from) {
    return { reps: String(from.reps), weight: String(displayWeight(from.weight_kg, units)) };
  }
  if (target) {
    return {
      // The bottom of a rep range: the number you have committed to, which you then edit up
      // if the set went better than that.
      reps: String(target.target_reps),
      weight:
        target.last_weight_kg === null
          ? ''
          : String(displayWeight(target.last_weight_kg, units)),
    };
  }
  return { reps: '', weight: '' };
}

export function WorkoutBuilder({
  date,
  units,
  seed,
  onDone,
  onCancel,
}: {
  date: string;
  units: UnitSystem;
  seed?: Seed;
  onDone: (opts?: { planFailed?: boolean }) => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  // Seeded once, in the initialisers: a later refetch of the plan must not clobber edits in
  // progress. The day's name goes with it — the server's rotation matches workouts.name
  // against split day names, so a planned session saved without it breaks "what's next".
  // A draft for this date wins over the seed: it is the same session, further along.
  const [restored] = useState(() => {
    const d = loadDraft();
    return d?.date === date ? d : null;
  });
  const [name, setName] = useState(restored?.name ?? seed?.dayName ?? '');
  const [picked, setPicked] = useState<Exercise[]>(
    () => restored?.picked ?? seed?.exercises.map((x) => x.exercise) ?? [],
  );
  const [rows, setRows] = useState<Row[]>(() => {
    for (const r of restored?.rows ?? []) nextKey = Math.max(nextKey, r.key + 1);
    return restored?.rows ?? [];
  });
  const [picking, setPicking] = useState(!seed && picked.length === 0);

  useEffect(() => {
    saveDraft({ date, seed, name, picked, rows });
  }, [date, seed, name, picked, rows]);

  const save = useMutation({
    mutationFn: async () => {
      await api.createWorkout({
        performed_on: date,
        name: name.trim() || null,
        sets: rows.map((r, i) => ({
          exercise_id: r.exercise_id,
          position: i,
          reps: Number(r.reps),
          weight_kg: storeWeight(Number(r.weight), units),
          rpe: null,
          is_warmup: r.is_warmup,
        })),
      });

      // Write the exercise list back to the plan, but only after the session is safely saved
      // and only if the list changed. A failure here must not look like a lost workout.
      if (!seed) return { planFailed: false };
      const planned = seed.exercises.map((x) => x.exercise.id);
      if (planned.length === picked.length && planned.every((id, i) => id === picked[i]!.id)) {
        return { planFailed: false };
      }
      try {
        await api.updateSplitDay(
          seed.dayId,
          picked.map((ex) => {
            const was = seed.exercises.find((x) => x.exercise.id === ex.id);
            return {
              exercise_id: ex.id,
              target_sets: was?.target_sets ?? DEFAULT_TARGET_SETS,
              target_reps: was?.target_reps ?? DEFAULT_TARGET_REPS,
              target_reps_max: was?.target_reps_max ?? null,
            };
          }),
        );
        return { planFailed: false };
      } catch {
        return { planFailed: true };
      }
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['training'] });
      void qc.invalidateQueries({ queryKey: ['splits'] });
      onDone(r);
    },
  });

  const addExercise = (ex: Exercise) => {
    if (!picked.some((p) => p.id === ex.id)) setPicked((cur) => [...cur, ex]);
    setPicking(false);
  };

  const ready = rows.length > 0 && rows.every(rowValid);

  return (
    <>
      <div className="card">
        <h2>{seed ? `${seed.dayName} day` : 'New workout'}</h2>
        <div className="field">
          <label htmlFor="w-name">Name (optional)</label>
          <input
            id="w-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Upper, Legs, Push…"
          />
        </div>
      </div>

      {picked.map((ex) => (
        <ExerciseBlock
          key={ex.id}
          exercise={ex}
          units={units}
          target={seed?.exercises.find((x) => x.exercise.id === ex.id)}
          // Shown on the lift's own card so a set is filled in where it was tapped, but `rows`
          // itself stays in tap order: that is what `position` saves, supersets and all.
          rows={rows.filter((r) => r.exercise_id === ex.id)}
          onAddSet={(fill) =>
            setRows((cur) => [
              ...cur,
              { key: nextKey++, exercise_id: ex.id, is_warmup: 0, ...fill },
            ])
          }
          onChangeSet={(key, patch) =>
            setRows((cur) => cur.map((x) => (x.key === key ? { ...x, ...patch } : x)))
          }
          onRemoveSet={(key) => setRows((cur) => cur.filter((x) => x.key !== key))}
          onRemoveExercise={() => {
            setPicked((cur) => cur.filter((p) => p.id !== ex.id));
            setRows((cur) => cur.filter((r) => r.exercise_id !== ex.id));
          }}
        />
      ))}

      {picking ? (
        <ExercisePicker onPick={addExercise} onClose={() => setPicking(false)} />
      ) : (
        <div className="btn-row">
          <button onClick={() => setPicking(true)}>+ Exercise</button>
        </div>
      )}

      <ErrorNote error={save.error} />

      {rows.length > 0 && !ready && (
        <p className="entry-sub" style={{ margin: '12px 16px 0' }}>
          Every set needs reps and a weight before this can save.
        </p>
      )}

      <div className="btn-row">
        <button
          className="btn-primary"
          // The longer label gets the wider share, so "(12 sets)" does not wrap on a phone.
          style={{ flex: 2 }}
          disabled={!ready || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending
            ? 'Saving…'
            : `Save workout (${rows.length} set${rows.length === 1 ? '' : 's'})`}
        </button>
        <button
          onClick={() => {
            // Cancel now throws away something that would otherwise have survived, so a
            // session with sets in it asks first.
            if (rows.length === 0 || window.confirm('Discard this workout and its sets?')) onCancel();
          }}
        >
          Cancel
        </button>
      </div>
    </>
  );
}

/**
 * One logged set, editable in place on its exercise's card. Reps and weight are what actually
 * happened. `label` is "Set 2" or "Warmup"; `lift` is only for screen readers, since the card
 * heading already names it visually.
 */
function SetRow({
  label,
  lift,
  row,
  unit,
  onChange,
  onRemove,
}: {
  label: string;
  lift: string;
  row: Row;
  unit: string;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="set-row">
      <div className="set-row-head">
        <span className="entry-name">{label}</span>
        <button
          className="toggle"
          aria-pressed={row.is_warmup === 1}
          onClick={() => onChange({ is_warmup: row.is_warmup ? 0 : 1 })}
        >
          Warmup
        </button>
      </div>
      <div className="set-row-fields">
        <input
          type="number"
          inputMode="numeric"
          aria-label={`Reps, ${label} (${lift})`}
          value={row.reps}
          onChange={(e) => onChange({ reps: e.target.value })}
        />
        <span className="entry-sub">×</span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          aria-label={`Weight in ${unit}, ${label} (${lift})`}
          value={row.weight}
          onChange={(e) => onChange({ weight: e.target.value })}
        />
        <span className="entry-sub">{unit}</span>
        <button className="btn-danger" aria-label={`Remove ${label} (${lift})`} onClick={onRemove}>
          ×
        </button>
      </div>
    </div>
  );
}

function ExerciseBlock({
  exercise,
  units,
  target,
  rows,
  onAddSet,
  onChangeSet,
  onRemoveSet,
  onRemoveExercise,
}: {
  exercise: Exercise;
  units: UnitSystem;
  target?: PlannedLift;
  rows: Row[];
  onAddSet: (fill: { reps: string; weight: string }) => void;
  onChangeSet: (key: number, patch: Partial<Row>) => void;
  onRemoveSet: (key: number) => void;
  onRemoveExercise: () => void;
}) {
  const unit = weightLabel(units);
  const demo = EXERCISE_DEMOS[exercise.name];
  const [showDemo, setShowDemo] = useState(false);
  const history = useQuery({
    queryKey: ['exercise', exercise.id, 'history'],
    queryFn: () => api.exerciseHistory(exercise.id),
  });

  const last = history.data?.last ?? null;
  // Warmups do not pay off the plan: three working sets are still owed after one.
  const done = rows.filter((r) => !r.is_warmup).length;
  const planned = target?.target_sets ?? 0;
  // The plan's sets still to start, by 0-based index, so set 2 of 3 knows it is set 2.
  const waiting = Array.from({ length: Math.max(0, planned - done) }, (_, i) => done + i);

  return (
    <div className="card">
      {/* Name and Remove on one line; the chips get a line of their own, since a phone
          has no room for a long name, two chips and a button side by side. */}
      <div className="card-head">
        <h3>{exercise.name}</h3>
        <div className="card-head-actions">
          {demo && (
            <button
              className="btn-ghost"
              aria-label={`How to do ${exercise.name}`}
              onClick={() => setShowDemo(true)}
            >
              How to
            </button>
          )}
          <button
            className="btn-ghost"
            aria-label={`Remove ${exercise.name}`}
            onClick={onRemoveExercise}
          >
            Remove
          </button>
        </div>
      </div>
      {demo && showDemo && (
        <ExerciseDemo name={exercise.name} demo={demo} onClose={() => setShowDemo(false)} />
      )}
      {(target || history.data?.best) && (
        <div className="chip-line">
          {target && <span className="chip">{targetLabel(target)}</span>}
          {history.data?.best && (
            <span className="chip">
              best {displayWeight(history.data.best.weight_kg, units)} {unit} ×{' '}
              {history.data.best.reps}
            </span>
          )}
        </div>
      )}

      {last ? (
        <p className="entry-sub" style={{ margin: '0 0 8px' }}>
          Last time ({friendlyDate(last.performed_on)}):{' '}
          {last.sets.map((s) => `${s.reps}×${displayWeight(s.weight_kg, units)}`).join(', ') ||
            '—'}
        </p>
      ) : (
        <p className="entry-sub" style={{ margin: '0 0 8px' }}>
          First time logging this one.
        </p>
      )}

      {rows.length > 0 && (
        <div className="lift-sets">
          {rows.map((r, i) => {
            // Numbered like the chips — working sets only — so the next chip's "Set 3"
            // follows the logged "Set 2" even with a warmup in between.
            const working = rows.slice(0, i + 1).filter((x) => !x.is_warmup).length;
            return (
              <SetRow
                key={r.key}
                label={r.is_warmup ? 'Warmup' : `Set ${working}`}
                lift={exercise.name}
                row={r}
                unit={unit}
                onChange={(patch) => onChangeSet(r.key, patch)}
                onRemove={() => onRemoveSet(r.key)}
              />
            );
          })}
        </div>
      )}

      {waiting.length > 0 ? (
        <>
          <p className="entry-sub" style={{ margin: '0 0 6px' }}>
            Tap each set as you start it
          </p>
          <div className="chip-row">
            {waiting.map((idx) => {
              const fill = prefill(idx, units, last, target);
              const numbers =
                fill.reps && fill.weight ? `${fill.reps} × ${fill.weight} ${unit}` : 'type it in';
              return (
                <button
                  key={idx}
                  className="chip-btn"
                  // Read aloud, the two visible lines are not enough: six cards on this
                  // screen each offer a "Set 1".
                  aria-label={`Start set ${idx + 1} of ${exercise.name}, ${numbers}`}
                  onClick={() => onAddSet(fill)}
                >
                  <span>Set {idx + 1}</span>
                  <span className="entry-sub">{numbers}</span>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {target && (
            <p className="entry-sub" style={{ margin: '0 0 8px' }}>
              All {planned} planned sets started.
            </p>
          )}
          <button
            style={{ width: '100%' }}
            onClick={() => onAddSet(prefill(done, units, last, target))}
          >
            {target ? '+ Extra set' : '+ Add set'}
          </button>
        </>
      )}
    </div>
  );
}

function ExercisePicker({
  onPick,
  onClose,
}: {
  onPick: (ex: Exercise) => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['exercises', q], queryFn: () => api.exercises(q) });

  const create = useMutation({
    mutationFn: () => api.createExercise(q.trim(), 'other'),
    onSuccess: (ex) => {
      void qc.invalidateQueries({ queryKey: ['exercises'] });
      onPick(ex);
    },
  });

  const exact = list.data?.some((e) => e.name.toLowerCase() === q.trim().toLowerCase());

  return (
    <div className="card">
      <div className="card-head">
        <h3>Pick an exercise</h3>
        <button className="btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>

      <input
        type="search"
        placeholder="Search or type a new one…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
        aria-label="Search exercises"
      />

      {list.isLoading && <Spinner />}

      {q.trim() && !exact && (
        <button
          className="btn-primary"
          style={{ width: '100%', marginTop: 10 }}
          disabled={create.isPending}
          onClick={() => create.mutate()}
        >
          + Create “{q.trim()}”
        </button>
      )}

      {list.data?.map((ex) => (
        <button
          key={ex.id}
          className="result"
          style={{ paddingLeft: 0, paddingRight: 0 }}
          onClick={() => onPick(ex)}
        >
          <div className="entry-main">
            <div className="entry-name">{ex.name}</div>
            <div className="entry-sub">
              {ex.last_performed_on ? `last ${friendlyDate(ex.last_performed_on)}` : 'never done'}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
