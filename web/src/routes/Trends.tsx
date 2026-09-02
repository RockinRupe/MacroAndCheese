import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { displayWeight, shortDate, weightLabel } from '@shared/index.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

interface Week {
  week_start: string;
  kcal_avg: number | null;
  protein_avg: number | null;
  days_logged: number;
  weight_avg_kg: number | null;
  weight_change_kg: number | null;
  volume_kg: number;
  workouts: number;
  cardio_min: number;
}

export default function Trends() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const units = settings.data?.units ?? 'imperial';
  const unit = weightLabel(units);

  const stats = useQuery<{ weeks: Week[] }>({
    queryKey: ['stats', 'weekly'],
    queryFn: () => fetch('/api/stats/weekly?weeks=12').then((r) => r.json()),
  });

  const weeks = [...(stats.data?.weeks ?? [])].reverse();

  return (
    <>
      <header className="topbar">
        <h1>Trends</h1>
        <Link className="btn-ghost" to="/body">
          Back
        </Link>
      </header>

      {stats.isLoading && <Spinner />}
      <ErrorNote error={stats.error} />

      {stats.isSuccess && weeks.length === 0 && (
        <div className="empty">
          Nothing to summarise yet. A week or two of logging and this gets useful.
        </div>
      )}

      {weeks.map((w) => (
        <div className="card" key={w.week_start}>
          <div className="meal">
            {/* textTransform reset: the shared rule title-cases meal names, which would
                turn this into "Week Of". */}
            <h3 style={{ textTransform: 'none' }}>Week of {shortDate(w.week_start)}</h3>
            {/* Averages from a partly-logged week are not comparable to a full one, so
                the day count is always shown next to them rather than buried. */}
            <span className="entry-sub">{w.days_logged}/7 days logged</span>
          </div>

          <div className="grid-2" style={{ marginTop: 6 }}>
            <Stat
              label="Avg calories"
              value={w.kcal_avg === null ? '—' : Math.round(w.kcal_avg)}
            />
            <Stat
              label="Avg protein"
              value={w.protein_avg === null ? '—' : `${Math.round(w.protein_avg)} g`}
            />
            <Stat
              label={`Weight (${unit})`}
              value={
                w.weight_avg_kg === null ? '—' : displayWeight(w.weight_avg_kg, units)
              }
            />
            <Stat
              label="Weight change"
              value={
                w.weight_change_kg === null
                  ? '—'
                  : `${w.weight_change_kg > 0 ? '+' : ''}${displayWeight(w.weight_change_kg, units)}`
              }
            />
            <Stat
              label="Training volume"
              value={
                w.volume_kg > 0
                  ? `${Math.round(displayWeight(w.volume_kg, units)).toLocaleString()} ${unit}`
                  : '—'
              }
            />
            <Stat
              label="Sessions"
              value={
                w.workouts + (w.cardio_min > 0 ? 1 : 0) > 0
                  ? `${w.workouts} lift${w.cardio_min > 0 ? ` · ${w.cardio_min}m cardio` : ''}`
                  : '—'
              }
            />
          </div>
        </div>
      ))}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <div className="macro-label" style={{ marginBottom: 2 }}>
        <span>{label}</span>
      </div>
      <div style={{ fontSize: '1.1rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </div>
    </div>
  );
}
