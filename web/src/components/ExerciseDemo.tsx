import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DemoMistake, ExerciseDemoInfo } from '../exerciseDemos.js';
import type { ExercisePlayer } from '../vendor/talktofit/ExercisePlayer.js';

const SLOW = 0.5;

/**
 * A lift in 3D: drag to turn it, tap a muscle to see only that one, tap a mistake to see it.
 *
 * The player is imported when this opens rather than with the app, because it brings three.js.
 * It is imported by hand and not with React.lazy: a failed import there throws while
 * rendering, which with no error boundary would blank the workout underneath.
 */
export function ExerciseDemo({
  name,
  demo,
  onAdd,
  onClose,
}: {
  name: string;
  demo: ExerciseDemoInfo;
  /** Given when there is a workout this lift could be added to. */
  onAdd?: () => void;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const player = useRef<ExercisePlayer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [problem, setProblem] = useState('');
  const [muscle, setMuscle] = useState(0); // 0 is all of them, as the player counts
  const [mistake, setMistake] = useState<DemoMistake | null>(null);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let gone = false;
    let made: ExercisePlayer | null = null;
    const el = canvas.current!;

    void (async () => {
      try {
        const { ExercisePlayer } = await import('../vendor/talktofit/ExercisePlayer.js');
        if (gone) return;
        made = new ExercisePlayer(el, {
          data: '/exercise-demos',
          // The working muscles are training data, so they get the data hue.
          accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
        });
        await made.load(
          demo.clip,
          'male',
          demo.muscles.map((m) => m.share),
        );
        if (gone) return;
        player.current = made;
        setStatus('ready');
      } catch (e) {
        if (gone) return;
        setProblem(e instanceof Error ? e.message : 'Something went wrong');
        setStatus('failed');
      }
    })();

    return () => {
      gone = true;
      player.current = null;
      if (!made) return;
      made.dispose();
      // Phones allow only a handful of WebGL contexts, and a disposed one lingers until it is
      // garbage collected. Hand it back now so the tenth demo of a session still opens.
      el.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [demo]);

  useEffect(() => {
    const opener = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const showForm = (m: DemoMistake | null) => {
    setMistake(m);
    player.current?.compare(m);
  };
  const showMuscle = (n: number) => {
    // A mistake paints its own spot over the muscles, so picking a muscle leaves it.
    if (mistake) showForm(null);
    setMuscle(n);
    player.current?.select(n);
  };
  const togglePlaying = () => {
    if (playing) player.current?.pause();
    else player.current?.play();
    setPlaying(!playing);
  };
  const toggleSlow = () => {
    if (player.current) player.current.speed = slow ? 1 : SLOW;
    setSlow(!slow);
  };

  const off = status !== 'ready';

  return createPortal(
    <div className="demo" role="dialog" aria-modal="true" aria-label={`How to do ${name}`}>
      <div className="demo-inner">
        <div className="card-head" style={{ margin: 0 }}>
          <h2 style={{ fontSize: 'var(--fs-title)' }}>{name}</h2>
          <button ref={closeButton} onClick={onClose}>
            Close
          </button>
        </div>

        <div className="demo-stage">
          <canvas ref={canvas} aria-label={`${name} in 3D. Drag to turn it.`} />
          {status === 'loading' && <div className="demo-status entry-sub">Loading…</div>}
          {status === 'failed' && (
            <div className="demo-status error" role="alert">
              {problem}
            </div>
          )}
        </div>

        <p className="demo-label">Muscles</p>
        <div className="demo-options">
          {demo.muscles.map((m, i) => {
            const on = !mistake && muscle === i + 1;
            return (
              <button
                key={m.name}
                disabled={off}
                aria-pressed={on}
                onClick={() => showMuscle(on ? 0 : i + 1)}
              >
                {m.name}
              </button>
            );
          })}
        </div>

        <p className="demo-label">Common mistakes</p>
        <div className="demo-options">
          <button disabled={off} aria-pressed={!mistake} onClick={() => showForm(null)}>
            Good form
          </button>
          {demo.mistakes.map((m) => (
            <button
              key={m.id}
              disabled={off}
              aria-pressed={mistake?.id === m.id}
              onClick={() => showForm(m)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="demo-controls">
          <button disabled={off} onClick={togglePlaying}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button disabled={off} aria-pressed={slow} onClick={toggleSlow}>
            {slow ? 'Normal speed' : 'Slow down'}
          </button>
        </div>
        {onAdd && (
          <button className="btn-primary demo-add" onClick={onAdd}>
            Add to workout
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
