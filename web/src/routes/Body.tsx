import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import {
  displayWeight,
  friendlyDate,
  storeWeight,
  todayStr,
  weightLabel,
} from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';
import { TrendChart } from '../components/TrendChart.js';
import { OneRepMax } from '../components/OneRepMax.js';

const RANGES = [
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: 'All', days: 0 },
];

export default function Body() {
  const qc = useQueryClient();
  const toast = useToast();
  const [range, setRange] = useState(30);
  const [value, setValue] = useState('');
  const [date, setDate] = useState(todayStr());

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const units = settings.data?.units ?? 'imperial';
  const unit = weightLabel(units);

  const series = useQuery({
    queryKey: ['weight', range],
    queryFn: () => api.weight(range || undefined),
  });

  /**
   * Prefill with the most recent weight. Bodyweight moves by tenths, so the last value is
   * a far better starting point than an empty box — most days it needs one digit changed.
   */
  useEffect(() => {
    if (value === '' && series.data?.latest) {
      setValue(String(displayWeight(series.data.latest.weight_kg, units)));
    }
  }, [series.data, units, value]);

  const save = useMutation({
    mutationFn: () =>
      api.saveWeight({
        logged_on: date,
        weight_kg: storeWeight(Number(value), units),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['weight'] });
      toast.show('Weight saved');
    },
  });

  const remove = useMutation({
    mutationFn: (d: string) => api.deleteWeight(d),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['weight'] }),
  });

  const data = series.data;
  const change = data?.change_kg ?? null;
  const valid = Number(value) > 0;

  return (
    <>
      <header className="topbar">
        <h1>Body</h1>
        <Link className="btn-ghost" to="/trends">
          Trends
        </Link>
      </header>

      <div className="card">
        <h2>Log weight</h2>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="w-value">Weight ({unit})</label>
            <input
              id="w-value"
              type="number"
              inputMode="decimal"
              step="any"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="w-date">Date</label>
            <input
              id="w-date"
              type="date"
              value={date}
              max={todayStr()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
        <ErrorNote error={save.error} />
        <button
          className="btn-primary"
          style={{ width: '100%' }}
          disabled={!valid || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? 'Saving…' : 'Save weight'}
        </button>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Trend</h3>
          <div style={{ display: 'flex', gap: 4 }}>
            {RANGES.map((r) => (
              <button
                key={r.label}
                className={range === r.days ? 'btn-primary' : 'btn-ghost'}
                style={{ minHeight: 30, padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => setRange(r.days)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {series.isLoading && <Spinner />}
        <ErrorNote error={series.error} />

        {data && !data.latest && (
          <p className="entry-sub" style={{ margin: 0 }}>
            No weigh-ins in this range yet. Log one above and the 7-day trend starts here.
          </p>
        )}

        {data?.latest && (
          <>
            <div className="figure-head" style={{ marginBottom: 6 }}>
              <div>
                <div className="figure-big">
                  {displayWeight(data.latest.trend_kg, units)}
                  <span className="figure-sub"> {unit}</span>
                </div>
                <div className="figure-sub">7-day trend</div>
              </div>
              {change !== null && (
                <div style={{ textAlign: 'right' }}>
                  <div className="figure-big" style={{ fontSize: 20 }}>
                    {/* A delta converts like a weight does, sign and all. */}
                    {change > 0 ? '+' : ''}
                    {displayWeight(change, units)}
                  </div>
                  <div className="figure-sub">over this range</div>
                </div>
              )}
            </div>
            <TrendChart points={data.points} units={units} />
            <p className="entry-sub" style={{ marginTop: 8 }}>
              The line is a 7-day average. Dots are what the scale actually said — day to
              day that is mostly water.
            </p>
          </>
        )}
      </div>

      {data && data.points.length > 0 && (
        <div className="card">
          <h2>History</h2>
          {[...data.points].reverse().slice(0, 20).map((p) => (
            <div className="entry" key={p.id}>
              <div className="entry-main">
                <div className="entry-name">{friendlyDate(p.logged_on)}</div>
                <div className="entry-sub">trend {displayWeight(p.trend_kg, units)}</div>
              </div>
              <div className="entry-value">
                {displayWeight(p.weight_kg, units)} {unit}
              </div>
              <button
                className="btn-danger"
                aria-label={`Delete weigh-in for ${p.logged_on}`}
                onClick={() => remove.mutate(p.logged_on)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <OneRepMax units={units} />

      {toast.node}
    </>
  );
}
