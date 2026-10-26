import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import { kcalFromMacros, todayStr, type Settings } from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';

export default function SettingsPage() {
  const qc = useQueryClient();
  const toast = useToast();

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const target = useQuery({
    queryKey: ['target', 'effective'],
    queryFn: () => api.effectiveTarget(todayStr()),
  });
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, retry: 0 });
  const usda = useQuery({ queryKey: ['usda', 'status'], queryFn: api.usdaStatus });

  const [usdaKey, setUsdaKey] = useState('');
  // Takes the value as an argument rather than reading state: `setUsdaKey('')` followed by
  // a mutate() in the same handler would otherwise still send the old, un-cleared value.
  const saveUsdaKey = useMutation({
    mutationFn: (key: string) => api.saveUsdaKey(key.trim()),
    onSuccess: (r) => {
      qc.setQueryData(['usda', 'status'], r);
      void qc.invalidateQueries({ queryKey: ['usda'] });
      setUsdaKey('');
      toast.show(r.configured ? 'USDA search on' : 'USDA key cleared');
    },
  });

  const backup = useMutation({
    mutationFn: () => api.backupNow(),
    onSuccess: () => toast.show('Backup saved'),
  });

  const [form, setForm] = useState({ kcal: '', protein_g: '', carb_g: '', fat_g: '' });

  useEffect(() => {
    if (!target.data) return;
    setForm({
      kcal: String(target.data.kcal || ''),
      protein_g: String(target.data.protein_g || ''),
      carb_g: String(target.data.carb_g || ''),
      fat_g: String(target.data.fat_g || ''),
    });
  }, [target.data]);

  const saveTarget = useMutation({
    mutationFn: () =>
      api.saveTarget({
        // Effective from today: yesterday and earlier stay judged against the old target.
        effective_from: todayStr(),
        kcal: Number(form.kcal) || 0,
        protein_g: Number(form.protein_g) || 0,
        carb_g: Number(form.carb_g) || 0,
        fat_g: Number(form.fat_g) || 0,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['day'] });
      void qc.invalidateQueries({ queryKey: ['target'] });
      toast.show('Targets saved');
    },
  });

  const saveSettings = useMutation({
    mutationFn: (patch: Partial<Settings>) => api.updateSettings(patch),
    onSuccess: (s) => {
      qc.setQueryData(['settings'], s);
      toast.show('Saved');
    },
  });

  const macroKcal = kcalFromMacros({
    protein_g: Number(form.protein_g) || 0,
    carb_g: Number(form.carb_g) || 0,
    fat_g: Number(form.fat_g) || 0,
  });
  const stated = Number(form.kcal) || 0;
  const mismatch = stated > 0 && macroKcal > 0 && Math.abs(macroKcal - stated) > stated * 0.06;

  if (settings.isLoading || target.isLoading) return <Spinner />;

  return (
    <>
      <header className="topbar">
        <h1>Settings</h1>
      </header>

      <ErrorNote error={settings.error ?? target.error} />

      <div className="card">
        <h2>Daily targets</h2>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="t-kcal">Calories</label>
            <input
              id="t-kcal"
              type="number"
              inputMode="numeric"
              value={form.kcal}
              onChange={(e) => setForm({ ...form, kcal: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="t-protein">Protein (g)</label>
            <input
              id="t-protein"
              type="number"
              inputMode="numeric"
              value={form.protein_g}
              onChange={(e) => setForm({ ...form, protein_g: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="t-carb">Carbs (g)</label>
            <input
              id="t-carb"
              type="number"
              inputMode="numeric"
              value={form.carb_g}
              onChange={(e) => setForm({ ...form, carb_g: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="t-fat">Fat (g)</label>
            <input
              id="t-fat"
              type="number"
              inputMode="numeric"
              value={form.fat_g}
              onChange={(e) => setForm({ ...form, fat_g: e.target.value })}
            />
          </div>
        </div>

        {mismatch && (
          <p className="error">
            Those macros add up to {Math.round(macroKcal)} kcal, but your calorie target says{' '}
            {stated}. Not wrong, just worth a look.
          </p>
        )}

        <ErrorNote error={saveTarget.error} />
        <button
          className="btn-primary"
          style={{ width: '100%', marginTop: 4 }}
          onClick={() => saveTarget.mutate()}
          disabled={saveTarget.isPending}
        >
          {saveTarget.isPending ? 'Saving…' : 'Save targets'}
        </button>
        <p className="entry-sub" style={{ marginTop: 10 }}>
          Applies from today onward. Past days keep the target they were logged against.
        </p>
      </div>

      <div className="card">
        <h2>Units</h2>
        <select
          value={settings.data?.units ?? 'imperial'}
          onChange={(e) => saveSettings.mutate({ units: e.target.value as Settings['units'] })}
        >
          <option value="imperial">Pounds and inches</option>
          <option value="metric">Kilograms and centimetres</option>
        </select>
        <p className="entry-sub" style={{ marginTop: 10 }}>
          Food is always logged in grams — that is what labels use.
        </p>
      </div>

      <div className="card">
        <h2>Training</h2>
        <Link className="btn" to="/splits" style={{ display: 'block', textAlign: 'center' }}>
          Splits
        </Link>
        <p className="entry-sub" style={{ marginTop: 10 }}>
          Pick a rotation like push / pull / legs and Train will suggest what is next.
        </p>
      </div>

      <div className="card">
        <h2>USDA food search</h2>
        <p className="entry-sub" style={{ marginTop: 0 }}>
          {usda.data?.configured
            ? 'On — searching USDA when your library has no match.'
            : 'Off. Get a free key at fdc.nal.usda.gov/api-key-signup to look up foods you have not saved yet.'}
        </p>
        <input
          type="password"
          value={usdaKey}
          onChange={(e) => setUsdaKey(e.target.value)}
          placeholder={usda.data?.configured ? 'Replace key…' : 'Paste your API key'}
          aria-label="USDA API key"
          autoComplete="off"
        />
        <ErrorNote error={saveUsdaKey.error} />
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button
            className="btn-primary"
            style={{ flex: 2 }}
            disabled={!usdaKey.trim() || saveUsdaKey.isPending}
            onClick={() => saveUsdaKey.mutate(usdaKey)}
          >
            Save key
          </button>
          {usda.data?.configured && (
            <button
              style={{ flex: 1 }}
              onClick={() => saveUsdaKey.mutate('')}
            >
              Clear
            </button>
          )}
        </div>
        <p className="entry-sub" style={{ marginTop: 10 }}>
          Stored on your own server and never shown again once saved.
        </p>
      </div>

      <div className="card">
        <h2>Your data</h2>
        <p className="entry-sub" style={{ marginTop: 0 }}>
          Everything lives in one SQLite file on your PC. These take a copy of it.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {/* Plain links, not fetch: the browser's own download handling is what saves
              the file, and it works the same on the phone. */}
          <a className="btn" href="/api/export.json" download style={{ flex: 1 }}>
            Export JSON
          </a>
          <a className="btn" href="/api/export.csv" download style={{ flex: 1 }}>
            Food log CSV
          </a>
        </div>
        <button
          style={{ width: '100%', marginTop: 8 }}
          onClick={() => backup.mutate()}
          disabled={backup.isPending}
        >
          {backup.isPending ? 'Backing up…' : 'Back up now'}
        </button>
        <ErrorNote error={backup.error} />
        {backup.isSuccess && (
          <p className="entry-sub" style={{ marginTop: 10, wordBreak: 'break-all' }}>
            Saved to <code>{backup.data.dir}</code>
          </p>
        )}
        <p className="entry-sub" style={{ marginTop: 10 }}>
          A backup is taken automatically when the server starts and once a day after
          that; the last 14 are kept in <code>data/backups</code>.
        </p>
      </div>

      <div className="card">
        <h2>Server</h2>
        <p className="entry-sub" style={{ margin: 0 }}>
          {health.isError
            ? 'Not reachable — check that your PC is awake and Tailscale is connected.'
            : health.data
              ? `Connected · ${health.data.db} migration(s) applied`
              : 'Checking…'}
        </p>
      </div>

      {toast.node}
    </>
  );
}
