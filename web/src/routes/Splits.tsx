import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';

export default function Splits() {
  const qc = useQueryClient();
  const toast = useToast();

  const active = useQuery({ queryKey: ['splits', 'active'], queryFn: api.activeSplit });
  const presets = useQuery({ queryKey: ['splits', 'presets'], queryFn: api.splitPresets });

  const [startDays, setStartDays] = useState<Record<string, number>>({});

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['splits'] });
    void qc.invalidateQueries({ queryKey: ['training'] });
  };

  const create = useMutation({
    mutationFn: (v: { preset: string; start_day: number }) => api.createSplit(v),
    onSuccess: () => {
      refresh();
      toast.show('Split created');
    },
  });

  const reorder = useMutation({
    mutationFn: (v: { splitId: number; dayIds: number[] }) =>
      api.reorderSplitDays(v.splitId, v.dayIds),
    onSuccess: refresh,
  });

  const split = active.data?.split ?? null;

  const move = (index: number, delta: number) => {
    if (!split) return;
    const ids = split.days.map((d) => d.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate({ splitId: split.id, dayIds: ids });
  };

  return (
    <>
      <header className="topbar">
        <h1>Splits</h1>
        <Link to="/settings">Settings</Link>
      </header>

      {(active.isLoading || presets.isLoading) && <Spinner />}
      <ErrorNote error={active.error ?? presets.error} />

      {split && (
        <div className="card">
          <h2>{split.name}</h2>
          {split.days.map((d, i) => (
            <div key={d.id} style={{ marginTop: 10 }}>
              <div className="meal">
                <h3>
                  {i + 1}. {d.name}
                </h3>
                <div className="btn-row" style={{ margin: 0 }}>
                  <button
                    aria-label={`Move ${d.name} up`}
                    disabled={i === 0 || reorder.isPending}
                    onClick={() => move(i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    aria-label={`Move ${d.name} down`}
                    disabled={i === split.days.length - 1 || reorder.isPending}
                    onClick={() => move(i, 1)}
                  >
                    ↓
                  </button>
                </div>
              </div>
              <div className="entry-sub">
                {d.exercises.map((x) => x.name).join(', ') || 'No lifts planned.'}
              </div>
            </div>
          ))}
          <ErrorNote error={reorder.error} />
          <p className="entry-sub" style={{ marginTop: 10 }}>
            To change a day&apos;s lifts, start that day from Train and add or remove them there.
          </p>
        </div>
      )}

      {presets.data && (
        <div className="card">
          <h2>{split ? 'Switch to a different split' : 'Choose a split'}</h2>
          {split && (
            <p className="error" style={{ marginTop: 0 }}>
              Creating a split deactivates the current one. Your current plan is kept, not
              deleted, but there is no way to bring it back from the app yet.
            </p>
          )}
          {presets.data.map((p) => (
            <div key={p.key} style={{ marginTop: 12 }}>
              <h3>{p.name}</h3>
              <div className="entry-sub">{p.days.map((d) => d.name).join(' → ')}</div>
              <div className="field" style={{ marginTop: 8 }}>
                <label htmlFor={`start-${p.key}`}>Start on</label>
                <select
                  id={`start-${p.key}`}
                  value={startDays[p.key] ?? 0}
                  onChange={(e) => setStartDays({ ...startDays, [p.key]: Number(e.target.value) })}
                >
                  {p.days.map((d, i) => (
                    <option key={d.name} value={i}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                className="btn-primary"
                style={{ width: '100%' }}
                disabled={create.isPending}
                onClick={() => create.mutate({ preset: p.key, start_day: startDays[p.key] ?? 0 })}
              >
                {create.isPending ? 'Creating…' : `Create ${p.name}`}
              </button>
            </div>
          ))}
          <ErrorNote error={create.error} />
        </div>
      )}

      {toast.node}
    </>
  );
}
