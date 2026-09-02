import type { DayLog } from '../api.js';

const MACROS = [
  { key: 'protein_g', label: 'Protein', color: 'var(--protein)' },
  { key: 'carb_g', label: 'Carbs', color: 'var(--carb)' },
  { key: 'fat_g', label: 'Fat', color: 'var(--fat)' },
] as const;

export function MacroBars({ day }: { day: DayLog }) {
  return (
    <div className="macros">
      {MACROS.map(({ key, label, color }) => {
        const p = day.progress[key];
        return (
          <div key={key}>
            <div className="macro-label">
              <span>{label}</span>
              <b>
                {Math.round(day.totals[key])}
                {p.target > 0 && <span className="muted">/{Math.round(p.target)}</span>}
              </b>
            </div>
            <div className={`bar${p.over ? ' over' : ''}`}>
              <span style={{ width: `${p.fraction * 100}%`, background: color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
