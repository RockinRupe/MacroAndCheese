import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { displayWeight, shortDate, weightLabel } from '@shared/index.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

export default function Trends() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const units = settings.data?.units ?? 'imperial';
  const unit = weightLabel(units);

  const stats = useQuery({
    queryKey: ['stats', 'weekly'],
    queryFn: () => api.weeklyStats(12),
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
          <div className="card-head">
            <h3>Week of {shortDate(w.week_start)}</h3>
          </div>

          {/* Training leads: it is logged every week, weigh-ins only some. A missing
              weight is a small grey dash; no lifting that week is a real zero. */}
          <div className="grid-2" style={{ marginTop: 6 }}>
            <Stat
              label="Training volume"
              lead
              value={
                <>
                  {Math.round(displayWeight(w.volume_kg, units)).toLocaleString()}
                  <span className="entry-sub"> {unit}</span>
                </>
              }
            />
            <Stat
              label="Sessions"
              value={
                <>
                  {w.workouts} {w.workouts === 1 ? 'lift' : 'lifts'}
                  {w.cardio_min > 0 && (
                    <span className="entry-sub"> · {w.cardio_min} min cardio</span>
                  )}
                </>
              }
            />
            <Stat
              label={`Average weight (${unit})`}
              value={w.weight_avg_kg === null ? null : displayWeight(w.weight_avg_kg, units)}
            />
            <Stat
              label="Weight change"
              value={
                w.weight_change_kg === null
                  ? null
                  : `${w.weight_change_kg > 0 ? '+' : ''}${displayWeight(w.weight_change_kg, units)}`
              }
            />
          </div>
        </div>
      ))}
    </>
  );
}

function Stat({
  label,
  value,
  lead = false,
}: {
  label: string;
  value: ReactNode;
  lead?: boolean;
}) {
  return (
    <div>
      <div className="stat-label">{label}</div>
      <div className={lead ? 'stat-value stat-lead' : 'stat-value'}>
        {value ?? <span className="entry-sub">—</span>}
      </div>
    </div>
  );
}
