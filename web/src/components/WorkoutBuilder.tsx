import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Exercise, type PlannedLift, type WorkoutSet } from '../api.js';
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
import { targetLabel } from '../format.js';

export type Draft = Omit<WorkoutSet, 'id'>;

/** A planned split day to start from. Weights in `exercises` are kg, as everywhere in state. */
export interface Seed {
  dayId: number;
  dayName: string;
  exercises: PlannedLift[];
}

/**
 * One draft row per target set. Where the lift has never been done there is nothing honest to
 * prefill: a 0 kg row would log real sets, so the card appears empty and the owner types it.
 * last_weight_kg is kg and so is Draft.weight_kg, so this is a straight copy.
 */
function seedSets(seed: Seed): Draft[] {
  return seed.exercises.flatMap((x) =>
    x.last_weight_kg === null
      ? []
      : Array.from({ length: x.target_sets }, () => ({
          exercise_id: x.exercise.id,
          position: 0,
          // The bottom of a rep range: the number you have committed to, which you then edit
          // up if the set went better than that.
          reps: x.target_reps,
          weight_kg: x.last_weight_kg as number,
          rpe: null,
          is_warmup: 0 as const,
        })),
  );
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
  const [name, setName] = useState(seed?.dayName ?? '');
  const [picked, setPicked] = useState<Exercise[]>(() => seed?.exercises.map((x) => x.exercise) ?? []);
  const [sets, setSets] = useState<Draft[]>(() => (seed ? seedSets(seed) : []));
  const [picking, setPicking] = useState(!seed);

  const save = useMutation({
    mutationFn: async () => {
      await api.createWorkout({
        performed_on: date,
        name: name.trim() || null,
        sets: sets.map((s, i) => ({ ...s, position: i })),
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
          sets={sets.filter((s) => s.exercise_id === ex.id)}
          onAddSet={(set) => setSets((cur) => [...cur, set])}
          onRemoveExercise={() => {
            setPicked((cur) => cur.filter((p) => p.id !== ex.id));
            setSets((cur) => cur.filter((s) => s.exercise_id !== ex.id));
          }}
          onRemoveSet={(idx) => {
            let seen = -1;
            setSets((cur) =>
              cur.filter((s) => {
                if (s.exercise_id !== ex.id) return true;
                seen += 1;
                return seen !== idx;
              }),
            );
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

      <div className="btn-row">
        <button
          className="btn-primary"
          disabled={sets.length === 0 || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? 'Saving…' : `Save workout (${sets.length} sets)`}
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </>
  );
}

function ExerciseBlock({
  exercise,
  units,
  target,
  sets,
  onAddSet,
  onRemoveSet,
  onRemoveExercise,
}: {
  exercise: Exercise;
  units: UnitSystem;
  target?: PlannedLift;
  sets: Draft[];
  onAddSet: (set: Draft) => void;
  onRemoveSet: (idx: number) => void;
  onRemoveExercise: () => void;
}) {
  const unit = weightLabel(units);
  const history = useQuery({
    queryKey: ['exercise', exercise.id, 'history'],
    queryFn: () => api.exerciseHistory(exercise.id),
  });

  const last = history.data?.last;
  const lastSet = last?.sets[0];

  // Prefill from last session: progressive overload means today usually looks like last
  // time, give or take a rep. Typing it from scratch every set is the main friction in a
  // lifting log.
  const [reps, setReps] = useState('');
  const [weight, setWeight] = useState('');
  const [warmup, setWarmup] = useState(false);
  const [seeded, setSeeded] = useState(false);

  if (!seeded && lastSet) {
    setSeeded(true);
    setReps(String(lastSet.reps));
    setWeight(String(displayWeight(lastSet.weight_kg, units)));
  }

  const canAdd = Number(reps) > 0 && Number(weight) >= 0 && weight !== '';

  return (
    <div className="card">
      <div className="meal">
        <h3>{exercise.name}</h3>
        {target && <span className="chip">{targetLabel(target)}</span>}
        {history.data?.best && (
          <span className="chip">
            best {displayWeight(history.data.best.weight_kg, units)} {unit} ×{' '}
            {history.data.best.reps}
          </span>
        )}
        <button
          className="btn-ghost"
          aria-label={`Remove ${exercise.name}`}
          onClick={onRemoveExercise}
        >
          Remove
        </button>
      </div>

      {last ? (
        <p className="entry-sub" style={{ margin: '0 0 8px' }}>
          Last time ({friendlyDate(last.performed_on)}):{' '}
          {last.sets
            .map((s) => `${s.reps}×${displayWeight(s.weight_kg, units)}`)
            .join(', ') || '—'}
        </p>
      ) : (
        <p className="entry-sub" style={{ margin: '0 0 8px' }}>
          First time logging this one.
        </p>
      )}

      {sets.map((s, i) => (
        <div className="entry" key={i}>
          <div className="entry-main">
            <div className="entry-name">
              Set {i + 1}: {s.reps} × {displayWeight(s.weight_kg, units)} {unit}
              {s.is_warmup ? ' (warmup)' : ''}
            </div>
          </div>
          <button className="btn-danger" aria-label={`Remove set ${i + 1}`} onClick={() => onRemoveSet(i)}>
            ×
          </button>
        </div>
      ))}

      <div className="grid-2" style={{ marginTop: 10 }}>
        <div className="field">
          <label htmlFor={`reps-${exercise.id}`}>Reps</label>
          <input
            id={`reps-${exercise.id}`}
            type="number"
            inputMode="numeric"
            value={reps}
            onChange={(e) => setReps(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={`weight-${exercise.id}`}>Weight ({unit})</label>
          <input
            id={`weight-${exercise.id}`}
            type="number"
            inputMode="decimal"
            step="any"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </div>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <input
          type="checkbox"
          checked={warmup}
          onChange={(e) => setWarmup(e.target.checked)}
          style={{ width: 'auto' }}
        />
        Warmup set (excluded from volume)
      </label>

      <button
        className="btn-primary"
        style={{ width: '100%' }}
        disabled={!canAdd}
        onClick={() =>
          onAddSet({
            exercise_id: exercise.id,
            position: 0,
            reps: Number(reps),
            weight_kg: storeWeight(Number(weight), units),
            rpe: null,
            is_warmup: warmup ? 1 : 0,
          })
        }
      >
        + Add set
      </button>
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
      <div className="meal">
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
