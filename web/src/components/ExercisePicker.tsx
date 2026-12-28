import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Exercise } from '../api.js';
import { friendlyDate, muscleGroupSchema, type MuscleGroup } from '@shared/index.js';
import { ErrorNote, Spinner } from './Feedback.js';
import { MovementBrowser } from './MovementBrowser.js';

const GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
  full_body: 'Full body',
};

/** How many recently done lifts stay above the folders: about one session's worth. */
const RECENT = 6;

/**
 * Lifts done lately on top, then the whole library in one folder per muscle group. Searching
 * drops the folders for a flat ranked list, since a search already says which lift is wanted.
 */
export function ExercisePicker({
  onPick,
  onClose,
}: {
  onPick: (ex: Exercise) => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [moving, setMoving] = useState(false);
  const [watching, setWatching] = useState(false);
  const list = useQuery({ queryKey: ['exercises', q], queryFn: () => api.exercises(q) });

  const create = useMutation({
    mutationFn: () => api.createExercise(q.trim(), 'other'),
    onSuccess: (ex) => {
      void qc.invalidateQueries({ queryKey: ['exercises'] });
      onPick(ex);
    },
  });

  const move = useMutation({
    mutationFn: ({ id, group }: { id: number; group: MuscleGroup | null }) =>
      api.moveExercise(id, group),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exercises'] }),
  });

  const searching = q.trim() !== '';
  const all = list.data ?? [];
  const exact = all.some((e) => e.name.toLowerCase() === q.trim().toLowerCase());
  // The server lists the most recently done first, so the folders keep that order inside too.
  const recent = all.filter((e) => e.last_performed_on).slice(0, RECENT);
  const folders = [
    ...muscleGroupSchema.options.map((g) => ({
      key: g as string,
      label: GROUP_LABELS[g],
      lifts: all.filter((e) => e.muscle_group === g),
    })),
    { key: 'none', label: 'Unassigned', lifts: all.filter((e) => !e.muscle_group) },
  ].filter((f) => f.lifts.length > 0);

  const toggle = (key: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const row = (ex: Exercise) =>
    moving ? (
      <div key={ex.id} className="entry">
        <div className="entry-main">
          <div className="entry-name">{ex.name}</div>
        </div>
        <select
          className="folder-select"
          aria-label={`Folder for ${ex.name}`}
          value={ex.muscle_group ?? ''}
          disabled={move.isPending}
          onChange={(e) =>
            move.mutate({ id: ex.id, group: (e.target.value || null) as MuscleGroup | null })
          }
        >
          <option value="">Unassigned</option>
          {muscleGroupSchema.options.map((g) => (
            <option key={g} value={g}>
              {GROUP_LABELS[g]}
            </option>
          ))}
        </select>
      </div>
    ) : (
      <button
        key={ex.id}
        className="result"
        style={{ paddingLeft: 0, paddingRight: 0 }}
        onClick={() => onPick(ex)}
      >
        <div className="entry-main">
          <div className="entry-name">{ex.name}</div>
          <div className="entry-sub">
            {ex.last_performed_on ? `last ${friendlyDate(ex.last_performed_on)}` : 'never done'}
          </div>
        </div>
      </button>
    );

  return (
    <div className="card picker">
      <div className="card-head">
        <h3>{moving ? 'Move exercises' : 'Pick an exercise'}</h3>
        <div className="card-head-actions">
          <button className="btn-ghost" onClick={() => setMoving(!moving)}>
            {moving ? 'Done' : 'Move'}
          </button>
          <button className="btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {/* Not focused on opening: on a phone the keyboard would cover the folders. */}
      <input
        type="search"
        placeholder={moving ? 'Search…' : 'Search or type a new one…'}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search exercises"
      />

      {!moving && !searching && (
        <button className="find-movement" onClick={() => setWatching(true)}>
          Find by movement
        </button>
      )}
      {watching && <MovementBrowser onPick={onPick} onClose={() => setWatching(false)} />}

      <ErrorNote error={list.error ?? create.error ?? move.error} />
      {list.isLoading && <Spinner />}

      {searching && !moving && !exact && (
        <button
          className="btn-primary"
          style={{ width: '100%', marginTop: 10 }}
          disabled={create.isPending}
          onClick={() => create.mutate()}
        >
          + Create “{q.trim()}”
        </button>
      )}

      {searching ? (
        all.map(row)
      ) : (
        <>
          {!moving && recent.length > 0 && (
            <>
              <h4 className="folder-heading">Recent</h4>
              {recent.map(row)}
              <h4 className="folder-heading">By muscle group</h4>
            </>
          )}
          {folders.map((f) => (
            <div key={f.key}>
              <button
                className="result folder"
                aria-expanded={open.has(f.key)}
                onClick={() => toggle(f.key)}
              >
                <span className="entry-main entry-name">{f.label}</span>
                <span className="entry-sub">{f.lifts.length}</span>
                <span className="folder-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
              {open.has(f.key) && <div className="folder-lifts">{f.lifts.map(row)}</div>}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
