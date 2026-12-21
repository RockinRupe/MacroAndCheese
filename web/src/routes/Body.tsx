import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type WeighIn } from '../api.js';
import {
  displayWeight,
  friendlyDate,
  friendlyTime,
  nowTimeStr,
  storeWeight,
  todayStr,
  weightLabel,
} from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';
import { TrendChart } from '../components/TrendChart.js';
import { OneRepMax } from '../components/OneRepMax.js';
import { Measurements } from '../components/Measurements.js';

/** Always offered, so the common cases need no typing; your own names are listed above them. */
const STARTER_SCALES = ['Home', 'Gym', 'Doctor'];
/** Select values that are not scale names. Scale names are trimmed, so neither can collide. */
const NO_SCALE = '';
const NEW_SCALE = ' new';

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
  const [time, setTime] = useState(nowTimeStr());
  /** The selected scale name, NO_SCALE, or NEW_SCALE while a new name is being typed. */
  const [scale, setScale] = useState<string | null>(null);
  const [newScale, setNewScale] = useState('');
  const formRef = useRef<HTMLDivElement>(null);

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const units = settings.data?.units ?? 'imperial';
  const unit = weightLabel(units);

  const series = useQuery({
    queryKey: ['weight', range],
    queryFn: () => api.weight(range || undefined),
  });

  const scales = useQuery({
    queryKey: ['weight', 'scales'],
    queryFn: api.weightScales,
  });
  const usedScales = scales.data ?? [];
  // Used names first (most recent at the top), then any starter not already among them —
  // compared without case, so a typed 'home' does not sit beside a starter 'Home'.
  const usedLower = usedScales.map((s) => s.toLowerCase());
  const scaleOptions = [
    ...usedScales,
    ...STARTER_SCALES.filter((s) => !usedLower.includes(s.toLowerCase())),
  ];

  /**
   * Prefill with the most recent weight. Bodyweight moves by tenths, so the last value is
   * a far better starting point than an empty box — most days it needs one digit changed.
   */
  useEffect(() => {
    if (value === '' && series.data?.latest) {
      setValue(String(displayWeight(series.data.latest.weight_kg, units)));
    }
  }, [series.data, units, value]);

  /**
   * Default to the scale used last: most weigh-ins are on the same scale as the one before,
   * so the picker should only need touching on a day you weighed somewhere else.
   */
  useEffect(() => {
    if (scale === null && scales.data) setScale(scales.data[0] ?? NO_SCALE);
  }, [scales.data, scale]);

  const chosenScale = scale === NEW_SCALE ? newScale.trim() : (scale ?? NO_SCALE);

  /** Load a past weigh-in into the form, so its time or scale can be corrected. */
  function edit(p: WeighIn) {
    setValue(String(displayWeight(p.weight_kg, units)));
    setDate(p.logged_on);
    setTime(p.logged_time ?? '');
    setScale(p.scale ?? NO_SCALE);
    setNewScale('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const save = useMutation({
    mutationFn: () =>
      api.saveWeight({
        logged_on: date,
        logged_time: time || null,
        scale: chosenScale || null,
        weight_kg: storeWeight(Number(value), units),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['weight'] });
      // A just-added name is now one of the used scales; select it there instead of
      // leaving the "new scale" box open with it typed in.
      if (scale === NEW_SCALE) {
        setScale(chosenScale || NO_SCALE);
        setNewScale('');
      }
      toast.show('Weight saved');
    },
  });

  const remove = useMutation({
    mutationFn: (d: string) => api.deleteWeight(d),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['weight'] }),
  });

  const data = series.data;
  const change = data?.change_kg ?? null;
  const valid = Number(value) > 0 && !(scale === NEW_SCALE && !newScale.trim());

  return (
    <>
      <header className="topbar">
        <h1>Body</h1>
        <Link className="btn-ghost" to="/trends">
          Trends
        </Link>
      </header>

      <div className="card" ref={formRef}>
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
        <div className="grid-2">
          <div className="field">
            <label htmlFor="w-time">Time</label>
            <input id="w-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="w-scale">Scale</label>
            <select
              id="w-scale"
              value={scale ?? NO_SCALE}
              onChange={(e) => setScale(e.target.value)}
            >
              {scaleOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              {/* A scale picked on an old weigh-in that is no longer offered still has to
                  show as selected, not silently fall back to the first option. */}
              {scale && scale !== NEW_SCALE && !scaleOptions.includes(scale) && (
                <option value={scale}>{scale}</option>
              )}
              <option value={NO_SCALE}>Not recorded</option>
              <option value={NEW_SCALE}>New scale…</option>
            </select>
          </div>
        </div>
        {scale === NEW_SCALE && (
          <div className="field">
            <label htmlFor="w-new-scale">New scale name</label>
            <input
              id="w-new-scale"
              type="text"
              maxLength={60}
              placeholder="e.g. Gym, Doctor, Mum's"
              autoFocus
              value={newScale}
              onChange={(e) => setNewScale(e.target.value)}
            />
          </div>
        )}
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
              <button
                className="entry-edit"
                aria-label={`Edit weigh-in for ${p.logged_on}`}
                onClick={() => edit(p)}
              >
                <span className="entry-name">
                  {friendlyDate(p.logged_on)}
                  {p.logged_time && (
                    <span className="entry-sub"> · {friendlyTime(p.logged_time)}</span>
                  )}
                </span>
                <span className="entry-sub">
                  {p.scale ? `${p.scale} · ` : ''}trend {displayWeight(p.trend_kg, units)}
                </span>
              </button>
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

      <Measurements units={units} />

      <OneRepMax units={units} />

      {toast.node}
    </>
  );
}
