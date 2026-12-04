import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import { targetLabel } from '../format.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';

export default function Splits() {
  const qc = useQueryClient();
  const toast = useToast();

  const active = useQuery({ queryKey: ['splits', 'active'], queryFn: api.activeSplit });
  const presets = useQuery({ queryKey: ['splits', 'presets'], queryFn: api.splitPresets });
  const all = useQuery({ queryKey: ['splits', 'all'], queryFn: api.splits });

  const [startDays, setStartDays] = useState<Record<string, number>>({});
  const [choosing, setChoosing] = useState(false);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['splits'] });
    void qc.invalidateQueries({ queryKey: ['training'] });
  };

  const create = useMutation({
    mutationFn: (v: { preset: string; start_day: number }) => api.createSplit(v),
    onSuccess: () => {
      refresh();
      setChoosing(false);
      toast.show('Split created');
    },
  });

  const activate = useMutation({
    mutationFn: (id: number) => api.activateSplit(id),
    onSuccess: (s) => {
      refresh();
      toast.show(`Switched to ${s.name}`);
    },
  });

  const reorder = useMutation({
    mutationFn: (v: { splitId: number; dayIds: number[] }) =>
      api.reorderSplitDays(v.splitId, v.dayIds),
    onSuccess: refresh,
  });

  const split = active.data?.split ?? null;
  const previous = (all.data ?? []).filter((s) => s.id !== split?.id);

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
              <div className="card-head">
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
              {d.exercises.length === 0 && <div className="entry-sub">No lifts planned.</div>}
              {d.exercises.map((x) => (
                <div className="entry" key={x.id}>
                  <div className="entry-main">
                    <div className="entry-name">{x.name}</div>
                  </div>
                  <span className="entry-sub">{targetLabel(x)}</span>
                </div>
              ))}
            </div>
          ))}
          <ErrorNote error={reorder.error} />
          <p className="entry-sub" style={{ marginTop: 10 }}>
            To change a day&apos;s lifts, start that day from Train and add or remove them there.
          </p>
        </div>
      )}

      {previous.length > 0 && (
        <div className="card">
          <h2>Your other splits</h2>
          <p className="entry-sub" style={{ marginTop: 0 }}>
            Nothing is deleted when you switch. Each one keeps the lifts you edited into it.
          </p>
          {previous.map((s) => (
            <div className="entry" key={s.id}>
              <div className="entry-main">
                <div className="entry-name">{s.name}</div>
                <div className="entry-sub">{s.days.join(' → ') || 'No days'}</div>
              </div>
              <button
                disabled={activate.isPending}
                onClick={() => activate.mutate(s.id)}
              >
                Use this
              </button>
            </div>
          ))}
          <ErrorNote error={activate.error ?? all.error} />
        </div>
      )}

      {presets.data && (
        <div className="card">
          <div className="card-head">
            <h2 style={{ margin: 0 }}>{split ? 'Start a different split' : 'Choose a split'}</h2>
            {split && (
              <button className="btn-ghost" onClick={() => setChoosing((c) => !c)}>
                {choosing ? 'Close' : 'Show'}
              </button>
            )}
          </div>

          {(choosing || !split) && (
            <>
              {split && (
                <p className="entry-sub">
                  This builds a fresh copy of the preset and makes it current. Your{' '}
                  {split.name} plan stays in “Your other splits” above, so you can switch back.
                </p>
              )}
              {presets.data.map((p) => (
                <div key={p.key} style={{ marginTop: 16 }}>
                  <h3>{p.name}</h3>
                  {p.days.map((d) => (
                    <div key={d.name} className="entry-sub" style={{ marginBottom: 4 }}>
                      <strong>{d.name}</strong>
                      {d.exercises.length > 0 && ' — '}
                      {d.exercises.map((x) => `${x.name} ${targetLabel(x)}`).join(', ')}
                    </div>
                  ))}
                  <div className="field" style={{ marginTop: 8 }}>
                    <label htmlFor={`start-${p.key}`}>Start on</label>
                    <select
                      id={`start-${p.key}`}
                      value={startDays[p.key] ?? 0}
                      onChange={(e) =>
                        setStartDays({ ...startDays, [p.key]: Number(e.target.value) })
                      }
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
                    onClick={() =>
                      create.mutate({ preset: p.key, start_day: startDays[p.key] ?? 0 })
                    }
                  >
                    {create.isPending ? 'Creating…' : `Start ${p.name}`}
                  </button>
                </div>
              ))}
              <ErrorNote error={create.error} />
            </>
          )}
        </div>
      )}

      {toast.node}
    </>
  );
}
