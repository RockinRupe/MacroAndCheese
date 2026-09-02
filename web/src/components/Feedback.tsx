import { useEffect, useState } from 'react';
import { ApiError } from '../api.js';

export function Spinner() {
  return <div className="spinner">Loading…</div>;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message =
    error instanceof ApiError || error instanceof Error ? error.message : 'Something went wrong';
  return (
    <div className="card">
      <p className="error" style={{ margin: 0 }}>
        {message}
      </p>
    </div>
  );
}

/** Brief confirmation after a log — enough to know it landed, not enough to be in the way. */
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1800);
    return () => clearTimeout(t);
  }, [message, onDone]);
  return <div className="toast">{message}</div>;
}

export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const node = message ? <Toast message={message} onDone={() => setMessage(null)} /> : null;
  return { show: setMessage, node };
}
