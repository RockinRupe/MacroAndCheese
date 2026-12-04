import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import type { Settings } from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from '../components/Feedback.js';

export default function SettingsPage() {
  const qc = useQueryClient();
  const toast = useToast();

  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, retry: 0 });
  const backup = useMutation({
    mutationFn: () => api.backupNow(),
    onSuccess: () => toast.show('Backup saved'),
  });

  const saveSettings = useMutation({
    mutationFn: (patch: Partial<Settings>) => api.updateSettings(patch),
    onSuccess: (s) => {
      qc.setQueryData(['settings'], s);
      toast.show('Saved');
    },
  });

  if (settings.isLoading) return <Spinner />;

  return (
    <>
      <header className="topbar">
        <h1>Settings</h1>
      </header>

      <ErrorNote error={settings.error} />

      <div className="card">
        <h2>Units</h2>
        <p className="entry-sub" style={{ margin: '-4px 0 12px' }}>
          How weights and measurements are shown. Everything is stored in kilograms either way.
        </p>
        <select
          aria-label="Units"
          value={settings.data?.units ?? 'imperial'}
          onChange={(e) => saveSettings.mutate({ units: e.target.value as Settings['units'] })}
        >
          <option value="imperial">Pounds and inches</option>
          <option value="metric">Kilograms and centimetres</option>
        </select>
      </div>

      <div className="card">
        <h2>Training</h2>
        <Link className="entry row-link" to="/splits">
          <div className="entry-main">
            <div className="entry-name">Splits</div>
            <div className="entry-sub">
              Pick a rotation like push / pull / legs and Train suggests what is next.
            </div>
          </div>
          <span className="entry-sub" aria-hidden="true">
            ›
          </span>
        </Link>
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
