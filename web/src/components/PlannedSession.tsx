import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { displayWeight, friendlyDate, weightLabel, type UnitSystem } from '@shared/index.js';
import { targetLabel } from '../format.js';
import { ErrorNote } from './Feedback.js';
import type { Seed } from './WorkoutBuilder.js';

/**
 * The next day of the active split, one tap from a pre-filled session. This is the Train
 * screen's answer to "what do I lift today?", so each lift gets its own row with its
 * target and what it was last time, rather than a comma list of names.
 */
export default function PlannedSession({
  units,
  onStart,
}: {
  units: UnitSystem;
  onStart: (seed: Seed) => void;
}) {
  const [selectedDayId, setSelectedDayId] = useState<number | undefined>(undefined);
  const next = useQuery({
    queryKey: ['training', 'next', selectedDayId],
    queryFn: () => api.trainingNext(selectedDayId),
  });

  // An unreachable server must not read as "no split configured".
  if (next.error) return <ErrorNote error={next.error} />;
  if (!next.data) return null;

  const { split, day, days, last_logged } = next.data;
  if (!split || !day) {
    return (
      <div className="card">
        <h2>No split yet</h2>
        <p className="entry-sub" style={{ margin: '0 0 14px' }}>
          Pick a rotation like push / pull / legs and this card will say what is next.
        </p>
        <Link className="btn btn-primary" to="/splits" style={{ width: '100%' }}>
          Set up a split
        </Link>
      </div>
    );
  }

  const unit = weightLabel(units);
  const lastDay = last_logged ? days.find((d) => d.id === last_logged.day_id) : undefined;

  return (
    <div className="card">
      <div className="card-head">
        <h2>Next up: {day.name}</h2>
        <select
          value={day.id}
          onChange={(e) => setSelectedDayId(Number(e.target.value))}
          aria-label="Training day"
          style={{ width: 'auto', minHeight: 36 }}
        >
          {days.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="plan-meta">
        <span>{split.name}</span>
        <Link to="/splits">Change split</Link>
      </div>
      <p className="entry-sub" style={{ margin: '-6px 0 4px' }}>
        {last_logged
          ? `Last session: ${lastDay ? `${lastDay.name}, ` : ''}${friendlyDate(last_logged.performed_on)}`
          : 'First session of this split'}
      </p>

      {day.exercises.length === 0 ? (
        <p className="entry-sub" style={{ margin: '0 0 16px' }}>
          No lifts planned for this day.
        </p>
      ) : (
        <ul className="plan-list">
          {day.exercises.map((x) => (
            <li key={x.exercise.id}>
              <span className="entry-name">{x.exercise.name}</span>
              <span className="entry-sub">{targetLabel(x)}</span>
              <span className="entry-value" style={{ minWidth: 64 }}>
                {x.last_weight_kg === null ? (
                  <span className="entry-sub">—</span>
                ) : (
                  <>
                    {displayWeight(x.last_weight_kg, units)}
                    <span className="entry-sub"> {unit}</span>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <button
        className="btn-primary"
        style={{ width: '100%' }}
        onClick={() => onStart({ dayId: day.id, dayName: day.name, exercises: day.exercises })}
      >
        Start {day.name}
      </button>
    </div>
  );
}
