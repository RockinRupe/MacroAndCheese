import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { friendlyDate } from '@shared/index.js';
import { ErrorNote } from './Feedback.js';
import type { Seed } from './WorkoutBuilder.js';

/** The next day of the active split, one tap from a pre-filled session. */
export default function PlannedSession({ onStart }: { onStart: (seed: Seed) => void }) {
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
        <p className="entry-sub" style={{ margin: 0 }}>
          Want a plan? <Link to="/splits">Set up a split</Link>
        </p>
      </div>
    );
  }

  const summary = day.exercises.map((x) => x.exercise.name).join(', ');
  const lastDay = last_logged ? days.find((d) => d.id === last_logged.day_id) : undefined;

  return (
    <div className="card">
      <div className="meal">
        <h3>Next: {day.name}</h3>
        <select
          value={day.id}
          onChange={(e) => setSelectedDayId(Number(e.target.value))}
          aria-label="Training day"
          style={{ width: 'auto' }}
        >
          {days.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <p className="entry-sub" style={{ margin: '0 0 8px' }}>
        {summary || 'No lifts planned for this day.'}
      </p>
      <p className="entry-sub" style={{ margin: '0 0 8px' }}>
        {split.name} · <Link to="/splits">change split</Link>
      </p>
      {last_logged && (
        <p className="entry-sub" style={{ margin: '0 0 8px' }}>
          Last logged {lastDay ? `${lastDay.name} ` : ''}
          {friendlyDate(last_logged.performed_on)}
        </p>
      )}
      <button
        className="btn-primary"
        style={{ width: '100%' }}
        onClick={() => onStart({ dayId: day.id, dayName: day.name, exercises: day.exercises })}
      >
        Start
      </button>
    </div>
  );
}
