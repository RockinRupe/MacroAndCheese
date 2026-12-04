import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import {
  addDays,
  displayWeight,
  friendlyDate,
  todayStr,
  weightLabel,
  type UnitSystem,
} from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';
import { WorkoutBuilder, type Seed } from '../components/WorkoutBuilder.js';
import PlannedSession from '../components/PlannedSession.js';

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
  const [seed, setSeed] = useState<Seed | null>(null);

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

      {date === todayStr() && !adding && (
        <PlannedSession
          units={units}
          onStart={(s) => {
            setSeed(s);
            setAdding('lift');
          }}
        />
      )}

      {day.isLoading && <Spinner />}
      <ErrorNote error={day.error} />

      {day.data?.workouts.length === 0 && day.data.cardio.length === 0 && !adding && (
        <div className="empty">Nothing logged for this day yet.</div>
      )}

      {day.data?.workouts.map((w) => (
        <div className="card" key={w.id}>
          <div className="card-head">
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
          seed={seed ?? undefined}
          onDone={(r) => {
            setAdding(null);
            setSeed(null);
            toast.show(r?.planFailed ? "Workout saved, but the plan wasn't updated" : 'Workout saved');
          }}
          onCancel={() => {
            setAdding(null);
            setSeed(null);
          }}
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
          {/* Secondary on purpose: on a planned day "Start" above is the screen's one
              primary action, and this is the way in for an unplanned session. */}
          <button onClick={() => setAdding('lift')}>+ Lift</button>
          <button onClick={() => setAdding('cardio')}>+ Cardio</button>
        </div>
      )}

      {toast.node}
    </>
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
