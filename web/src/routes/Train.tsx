import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Exercise, type WorkoutSet } from '../api.js';
import {
  addDays,
  displayWeight,
  friendlyDate,
  storeWeight,
  todayStr,
  weightLabel,
  type UnitSystem,
} from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';

type Draft = Omit<WorkoutSet, 'id'>;

export default function Train() {
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? todayStr();
  const qc = useQueryClient();
  const toast = useToast();

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const units: UnitSystem = settings.data?.units ?? 'imperial';

  const day = useQuery({
    queryKey: ['training', date],
    queryFn: () => api.trainingDay(date),
  });

  const [adding, setAdding] = useState<'lift' | 'cardio' | null>(null);

  const removeWorkout = useMutation({
    mutationFn: (id: number) => api.deleteWorkout(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['training'] }),
  });
  const removeCardio = useMutation({
    mutationFn: (id: number) => api.deleteCardio(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['training'] }),
  });

  const unit = weightLabel(units);
  const goto = (delta: number) => setParams({ date: addDays(date, delta) });

  return (
    <>
      <header className="topbar">
        <h1>{friendlyDate(date)}</h1>
        <div className="daynav">
          <button onClick={() => goto(-1)} aria-label="Previous day">
            ‹
          </button>
          {date !== todayStr() && (
            <button className="btn-ghost" onClick={() => setParams({})}>
              Today
            </button>
          )}
          <button onClick={() => goto(1)} aria-label="Next day" disabled={date >= todayStr()}>
            ›
          </button>
        </div>
      </header>

      {day.isLoading && <Spinner />}
      <ErrorNote error={day.error} />

      {day.data?.workouts.length === 0 && day.data.cardio.length === 0 && !adding && (
        <div className="empty">Nothing logged for this day yet.</div>
      )}

      {day.data?.workouts.map((w) => (
        <div className="card" key={w.id}>
          <div className="meal">
            <h3>{w.name || 'Workout'}</h3>
            <span className="entry-sub">
              {/* Tonnage to the tenth of a pound is noise; whole units read better. */}
              {w.set_count} sets · {Math.round(displayWeight(w.volume_kg, units))} {unit} volume
            </span>
          </div>

          {w.exercises.map((ex) => (
            <div key={ex.exercise_id} style={{ marginTop: 8 }}>
              <div className="entry-name" style={{ fontWeight: 600 }}>
                {ex.name}
              </div>
              {ex.sets.map((s, i) => (
                <div className="entry-sub" key={s.id}>
                  {i + 1}. {s.reps} × {displayWeight(s.weight_kg, units)} {unit}
                  {s.is_warmup ? ' (warmup)' : ''}
                  {s.rpe ? ` @ RPE ${s.rpe}` : ''}
                </div>
              ))}
            </div>
          ))}

          <button
            className="btn-danger"
            style={{ width: '100%', marginTop: 10 }}
            onClick={() => removeWorkout.mutate(w.id)}
          >
            Delete workout
          </button>
        </div>
      ))}

      {day.data && day.data.cardio.length > 0 && (
        <div className="card">
          <h2>Cardio</h2>
          {day.data.cardio.map((c) => (
            <div className="entry" key={c.id}>
              <div className="entry-main">
                <div className="entry-name">{c.activity}</div>
                <div className="entry-sub">
                  {c.duration_min} min
                  {c.distance_km ? ` · ${c.distance_km} km` : ''}
                  {c.kcal ? ` · ${c.kcal} kcal` : ''}
                </div>
              </div>
              <button
                className="btn-danger"
                aria-label={`Delete ${c.activity}`}
                onClick={() => removeCardio.mutate(c.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {adding === 'lift' && (
        <WorkoutBuilder
          date={date}
          units={units}
          onDone={() => {
            setAdding(null);
            toast.show('Workout saved');
          }}
          onCancel={() => setAdding(null)}
        />
      )}

      {adding === 'cardio' && (
        <CardioForm
          date={date}
          onDone={() => {
            setAdding(null);
            toast.show('Cardio saved');
          }}
          onCancel={() => setAdding(null)}
        />
      )}

      {!adding && (
        <div className="btn-row">
          <button className="btn-primary" onClick={() => setAdding('lift')}>
            + Lift
          </button>
          <button onClick={() => setAdding('cardio')}>+ Cardio</button>
        </div>
      )}

      {toast.node}
    </>
  );
}

function WorkoutBuilder({
  date,
  units,
  onDone,
  onCancel,
}: {
  date: string;
  units: UnitSystem;
  onDone: () => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Exercise[]>([]);
  const [sets, setSets] = useState<Draft[]>([]);
  const [picking, setPicking] = useState(true);

  const save = useMutation({
    mutationFn: () =>
      api.createWorkout({
        performed_on: date,
        name: name.trim() || null,
        sets: sets.map((s, i) => ({ ...s, position: i })),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['training'] });
      onDone();
    },
  });

  const addExercise = (ex: Exercise) => {
    if (!picked.some((p) => p.id === ex.id)) setPicked((cur) => [...cur, ex]);
    setPicking(false);
  };

  return (
    <>
      <div className="card">
        <h2>New workout</h2>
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
          sets={sets.filter((s) => s.exercise_id === ex.id)}
          onAddSet={(set) => setSets((cur) => [...cur, set])}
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
  sets,
  onAddSet,
  onRemoveSet,
}: {
  exercise: Exercise;
  units: UnitSystem;
  sets: Draft[];
  onAddSet: (set: Draft) => void;
  onRemoveSet: (idx: number) => void;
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
        {history.data?.best && (
          <span className="chip">
            best {displayWeight(history.data.best.weight_kg, units)} {unit} ×{' '}
            {history.data.best.reps}
          </span>
        )}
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

function CardioForm({
  date,
  onDone,
  onCancel,
}: {
  date: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  const [activity, setActivity] = useState('');
  const [minutes, setMinutes] = useState('');
  const [distance, setDistance] = useState('');
  const [kcal, setKcal] = useState('');

  const save = useMutation({
    mutationFn: () =>
      api.createCardio({
        performed_on: date,
        activity: activity.trim(),
        duration_min: Number(minutes),
        distance_km: distance ? Number(distance) : null,
        kcal: kcal ? Number(kcal) : null,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['training'] });
      onDone();
    },
  });

  const valid = activity.trim().length > 0 && Number(minutes) > 0;

  return (
    <div className="card">
      <h2>Cardio</h2>
      <div className="field">
        <label htmlFor="c-activity">Activity</label>
        <input
          id="c-activity"
          value={activity}
          onChange={(e) => setActivity(e.target.value)}
          placeholder="Run, Bike, Walk…"
          autoFocus
        />
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="c-min">Minutes</label>
          <input
            id="c-min"
            type="number"
            inputMode="decimal"
            step="any"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="c-dist">Distance (km, optional)</label>
          <input
            id="c-dist"
            type="number"
            inputMode="decimal"
            step="any"
            value={distance}
            onChange={(e) => setDistance(e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="c-kcal">Calories burned (optional)</label>
        <input
          id="c-kcal"
          type="number"
          inputMode="numeric"
          value={kcal}
          onChange={(e) => setKcal(e.target.value)}
        />
      </div>

      <ErrorNote error={save.error} />

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          className="btn-primary"
          style={{ flex: 2 }}
          disabled={!valid || save.isPending}
          onClick={() => save.mutate()}
        >
          Save
        </button>
        <button style={{ flex: 1 }} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
