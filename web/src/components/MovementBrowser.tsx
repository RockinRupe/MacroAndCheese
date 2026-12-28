import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { api, type Exercise } from '../api.js';
import { demoFor } from '../exerciseDemos.js';
import { MOVEMENTS, PREVIEW_FRAMES, type Movement } from '../movements.js';
import previewSeconds from '../previewSeconds.json';
import { ExerciseDemo } from './ExerciseDemo.js';
import { ErrorNote, Spinner } from './Feedback.js';

const SECONDS: Readonly<Record<string, number>> = previewSeconds;

/**
 * Finding a lift by what it looks like: a wall of movements, each playing, then the lifts that
 * move that way. Tapping a lift opens its 3D demo, which is also where it is added when there
 * is a workout to add it to (`onPick`).
 */
export function MovementBrowser({
  onPick,
  onClose,
}: {
  onPick?: (ex: Exercise) => void;
  onClose: () => void;
}) {
  const [movement, setMovement] = useState<Movement | null>(null);
  const [lift, setLift] = useState<Exercise | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const leave = useRef<HTMLButtonElement>(null);
  const wallScroll = useRef(0);
  const list = useQuery({ queryKey: ['exercises', ''], queryFn: () => api.exercises() });

  // By lower-case name, as demoFor matches: a lift typed in by hand may differ in case.
  const byName = new Map((list.data ?? []).map((e) => [e.name.toLowerCase(), e]));
  const shown = (movement?.lifts ?? []).flatMap((name) => byName.get(name.toLowerCase()) ?? []);
  const demo = lift && demoFor(lift.name);

  const open = (m: Movement) => {
    wallScroll.current = page.current?.scrollTop ?? 0;
    setMovement(m);
  };
  const back = useCallback(() => setMovement(null), []);
  const closeLift = useCallback(() => setLift(null), []);

  // Each list starts at its top, and the wall comes back where it was left.
  useEffect(() => {
    if (page.current) page.current.scrollTop = movement ? 0 : wallScroll.current;
    leave.current?.focus({ preventScroll: true });
  }, [movement]);

  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  useEffect(() => {
    // An open demo handles Escape itself, and must be the only thing it closes.
    if (lift) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (movement) back();
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lift, movement, back, onClose]);

  return createPortal(
    <div
      ref={page}
      className="demo movements"
      role="dialog"
      aria-modal="true"
      aria-label="Find an exercise by movement"
    >
      <div className="movements-inner">
        <div className="movements-head">
          <h2>{movement ? movement.label : 'Find by movement'}</h2>
          <button ref={leave} onClick={movement ? back : onClose}>
            {movement ? 'Back' : 'Close'}
          </button>
        </div>

        {movement ? (
          <>
            <ErrorNote error={list.error} />
            {list.isLoading && <Spinner />}
            <div className="movement-grid">
              {shown.map((ex) => (
                <Tile key={ex.id} lift={ex.name} label={ex.name} onClick={() => setLift(ex)} />
              ))}
            </div>
          </>
        ) : (
          <div className="movement-grid">
            {MOVEMENTS.map((m) => (
              <Tile
                key={m.id}
                lift={m.lifts[0]!}
                label={m.label}
                note={`${m.lifts.length} exercises`}
                onClick={() => open(m)}
              />
            ))}
          </div>
        )}
      </div>

      {lift && demo && (
        <ExerciseDemo
          name={lift.name}
          demo={demo}
          onAdd={onPick && (() => onPick(lift))}
          onClose={closeLift}
        />
      )}
    </div>,
    document.body,
  );
}

/**
 * A lift playing on a loop. A strip of stills rather than the 3D player: a screen of these
 * would be more bodies than a phone can animate, and each one a separate WebGL context.
 */
function Tile({
  lift,
  label,
  note,
  onClick,
}: {
  lift: string;
  label: string;
  note?: string;
  onClick: () => void;
}) {
  const clip = demoFor(lift)?.clip ?? '';
  return (
    <button className="movement-tile" onClick={onClick}>
      <span className="movement-film">
        <img
          src={`/exercise-demos/previews/${clip}.webp`}
          alt=""
          loading="lazy"
          decoding="async"
          style={{
            animationDuration: `${SECONDS[clip] ?? 4}s`,
            animationTimingFunction: `steps(${PREVIEW_FRAMES})`,
          }}
        />
      </span>
      <span className="movement-name">{label}</span>
      {note && <span className="entry-sub">{note}</span>}
    </button>
  );
}
