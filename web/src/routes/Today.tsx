import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type DayLog, type LogEntry } from '../api.js';
import { addDays, friendlyDate, todayStr, MEALS, type Meal } from '@shared/index.js';
import { MacroBars } from '../components/MacroBars.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

export default function Today() {
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? todayStr();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [openEntry, setOpenEntry] = useState<number | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['day', date],
    queryFn: () => api.day(date),
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteLog(id),
    onSuccess: (day) => {
      qc.setQueryData(['day', date], day);
      setOpenEntry(null);
    },
  });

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
          <button
            onClick={() => goto(1)}
            aria-label="Next day"
            // Logging into the future is almost always a mis-tap, not an intention.
            disabled={date >= todayStr()}
          >
            ›
          </button>
        </div>
      </header>

      {isLoading && <Spinner />}
      <ErrorNote error={error} />

      {data && (
        <>
          <Summary day={data} />

          {MEALS.map((meal) => (
            <MealCard
              key={meal}
              meal={meal}
              day={data}
              date={date}
              openEntry={openEntry}
              onToggleEntry={(id) => setOpenEntry((cur) => (cur === id ? null : id))}
              onDelete={(id) => remove.mutate(id)}
              onAdd={() => navigate(`/add?date=${date}&meal=${meal}`)}
            />
          ))}

          <div className="btn-row">
            <Link className="btn btn-primary" to={`/add?date=${date}`}>
              + Log food
            </Link>
          </div>
        </>
      )}
    </>
  );
}

function Summary({ day }: { day: DayLog }) {
  const { kcal } = day.progress;
  const hasTarget = day.target.kcal > 0;

  return (
    <div className="card">
      <div className="kcal-head">
        <div>
          <div className="kcal-big">{Math.round(day.totals.kcal)}</div>
          <div className="kcal-sub">calories</div>
        </div>
        {hasTarget && (
          <div style={{ textAlign: 'right' }}>
            <div className={`kcal-big${kcal.over ? ' ' : ''}`} style={{ fontSize: '1.3rem' }}>
              {Math.abs(Math.round(kcal.remaining))}
            </div>
            <div className={`kcal-sub${kcal.over ? ' over' : ''}`}>
              {kcal.over ? 'over' : 'left'} of {Math.round(day.target.kcal)}
            </div>
          </div>
        )}
      </div>

      {hasTarget ? (
        <>
          <div className={`bar${kcal.over ? ' over' : ''}`}>
            <span style={{ width: `${kcal.fraction * 100}%`, background: 'var(--accent)' }} />
          </div>
          <MacroBars day={day} />
        </>
      ) : (
        <p className="muted" style={{ fontSize: '0.88rem', margin: '4px 0 0' }}>
          No target set —{' '}
          <Link to="/settings" style={{ color: 'var(--accent)' }}>
            set one in Settings
          </Link>{' '}
          to track calories remaining.
        </p>
      )}
    </div>
  );
}

function MealCard({
  meal,
  day,
  date,
  openEntry,
  onToggleEntry,
  onDelete,
  onAdd,
}: {
  meal: Meal;
  day: DayLog;
  date: string;
  openEntry: number | null;
  onToggleEntry: (id: number) => void;
  onDelete: (id: number) => void;
  onAdd: () => void;
}) {
  const group = day.meals.find((m) => m.meal === meal);
  const entries = group?.entries ?? [];

  return (
    <div className="card">
      <div className="meal">
        <h3>{meal}</h3>
        <span className="entry-sub">
          {entries.length > 0 ? `${Math.round(group!.totals.kcal)} kcal` : ''}
        </span>
      </div>

      {entries.length === 0 ? (
        <button className="btn-ghost" onClick={onAdd} style={{ width: '100%' }}>
          + Add
        </button>
      ) : (
        <>
          {entries.map((e) => (
            <EntryRow
              key={e.id}
              entry={e}
              date={date}
              open={openEntry === e.id}
              onToggle={() => onToggleEntry(e.id)}
              onDelete={() => onDelete(e.id)}
            />
          ))}
          <button className="btn-ghost" onClick={onAdd} style={{ width: '100%', marginTop: 6 }}>
            + Add
          </button>
        </>
      )}
    </div>
  );
}

function EntryRow({
  entry,
  date,
  open,
  onToggle,
  onDelete,
}: {
  entry: LogEntry;
  date: string;
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const qc = useQueryClient();
  const [grams, setGrams] = useState(String(entry.grams));

  const save = useMutation({
    mutationFn: () => api.updateLog(entry.id, { grams: Number(grams) }),
    onSuccess: (day) => {
      qc.setQueryData(['day', date], day);
      onToggle();
    },
  });

  return (
    <>
      <div className="entry" onClick={onToggle} role="button" tabIndex={0}>
        <div className="entry-main">
          <div className="entry-name">{entry.label}</div>
          <div className="entry-sub">
            {entry.grams} g · P {entry.protein_g} · C {entry.carb_g} · F {entry.fat_g}
          </div>
        </div>
        <div className="entry-kcal">{Math.round(entry.kcal)}</div>
      </div>

      {open && (
        <div style={{ display: 'flex', gap: 8, padding: '4px 0 10px' }}>
          <input
            type="number"
            inputMode="decimal"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            aria-label="Grams"
            style={{ flex: 1 }}
          />
          <button
            className="btn-primary"
            onClick={() => save.mutate()}
            disabled={!Number(grams) || save.isPending}
          >
            Save
          </button>
          <button className="btn-danger" onClick={onDelete}>
            Delete
          </button>
        </div>
      )}
    </>
  );
}
