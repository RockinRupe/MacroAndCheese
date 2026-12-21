import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import {
  displayLength,
  friendlyDate,
  lengthLabel,
  storeLength,
  todayStr,
  type MeasurementDay,
  type MeasurementSite,
  type SiteSummary,
  type UnitSystem,
} from '@shared/index.js';
import { ErrorNote, Spinner, useToast } from './Feedback.js';

const LABELS: Record<MeasurementSite, string> = {
  neck: 'Neck',
  shoulders: 'Shoulders',
  chest: 'Chest',
  waist: 'Waist',
  hips: 'Hips',
  left_arm: 'Left arm',
  right_arm: 'Right arm',
  left_thigh: 'Left thigh',
  right_thigh: 'Right thigh',
  left_calf: 'Left calf',
  right_calf: 'Right calf',
};

/** How the form lays the sites out: torso first, then each limb as a left/right pair. */
const FORM_GROUPS: { title: string; sites: MeasurementSite[] }[] = [
  { title: 'Torso', sites: ['neck', 'shoulders', 'chest', 'waist', 'hips'] },
  { title: 'Arms', sites: ['left_arm', 'right_arm'] },
  { title: 'Thighs', sites: ['left_thigh', 'right_thigh'] },
  { title: 'Calves', sites: ['left_calf', 'right_calf'] },
];

/** Typed text per site; a site with no entry (or '') was not measured. */
type Draft = Partial<Record<MeasurementSite, string>>;

/** A delta in the owner's units with its sign, or "no change". */
function signed(cm: number, units: UnitSystem): string {
  const v = displayLength(cm, units);
  if (v === 0) return 'no change';
  return `${v > 0 ? '+' : ''}${v} ${lengthLabel(units)}`;
}

/**
 * Tape measurements on the Body tab: the latest reading of each site with how it moved, and
 * a form that saves one day at a time.
 *
 * Picking a date that already has measurements loads them, so saving can never quietly
 * overwrite a day with a half-empty form — the gap the weigh-in form still has.
 */
export function Measurements({ units }: { units: UnitSystem }) {
  const qc = useQueryClient();
  const toast = useToast();
  const unit = lengthLabel(units);
  const formRef = useRef<HTMLDivElement>(null);

  const state = useQuery({ queryKey: ['measurements'], queryFn: api.measurements });

  const [date, setDate] = useState(todayStr());
  const [draft, setDraft] = useState<Draft>({});
  /**
   * The stored cm behind each value loaded from a saved day, keyed by the text it was shown
   * as. Saving an untouched box sends the stored number back, so re-saving a day in inches
   * does not round every reading through 0.1 in and drift it a little each time.
   */
  const [loaded, setLoaded] = useState<Partial<Record<MeasurementSite, [string, number]>>>({});
  const [showDays, setShowDays] = useState(false);

  const days = state.data?.days ?? [];
  const existing = days.find((d) => d.logged_on === date) ?? null;

  function load(day: MeasurementDay | null) {
    const nextDraft: Draft = {};
    const nextLoaded: typeof loaded = {};
    for (const [site, cm] of Object.entries(day?.values ?? {}) as [MeasurementSite, number][]) {
      const text = String(displayLength(cm, units));
      nextDraft[site] = text;
      nextLoaded[site] = [text, cm];
    }
    setDraft(nextDraft);
    setLoaded(nextLoaded);
  }

  // Whenever the chosen date (or what is saved for it) changes, show that day's readings —
  // or an empty form for a day with none.
  const existingKey = existing ? JSON.stringify(existing.values) : '';
  useEffect(() => {
    load(existing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, existingKey, units]);

  function edit(day: MeasurementDay) {
    setDate(day.logged_on);
    load(day);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const values: Partial<Record<MeasurementSite, number>> = {};
  for (const [site, text] of Object.entries(draft) as [MeasurementSite, string][]) {
    const n = Number(text);
    if (text.trim() === '' || !(n > 0)) continue;
    const original = loaded[site];
    values[site] = original && original[0] === text ? original[1] : storeLength(n, units);
  }
  const filled = Object.keys(values).length;
  const invalid = (Object.values(draft) as string[]).some(
    (t) => t.trim() !== '' && !(Number(t) > 0),
  );

  const save = useMutation({
    mutationFn: () => api.saveMeasurementDay({ logged_on: date, values }),
    onSuccess: (summary) => {
      qc.setQueryData(['measurements'], summary);
      toast.show(existing ? 'Measurements updated' : 'Measurements saved');
    },
  });

  const remove = useMutation({
    mutationFn: (d: string) => api.deleteMeasurementDay(d),
    onSuccess: (summary) => qc.setQueryData(['measurements'], summary),
  });

  function confirmDelete(day: MeasurementDay) {
    const n = Object.keys(day.values).length;
    const what = n === 1 ? 'the measurement' : `all ${n} measurements`;
    if (window.confirm(`Delete ${what} from ${friendlyDate(day.logged_on)}?`)) {
      remove.mutate(day.logged_on);
    }
  }

  const sites = state.data?.sites ?? [];

  return (
    <>
      <div className="card">
        <div className="card-head">
          <h3>Measurements</h3>
          {days[0] && (
            <span className="entry-sub">Last taken {friendlyDate(days[0].logged_on)}</span>
          )}
        </div>

        {state.isLoading && <Spinner />}
        <ErrorNote error={state.error} />

        {state.data && sites.length === 0 && (
          <p className="entry-sub" style={{ margin: 0 }}>
            Nothing measured yet. Use a soft tape, snug but not pressing in, at the same spot
            and time of day each time, and the changes here will mean something.
          </p>
        )}

        {sites.map((s) => (
          <SiteRow key={s.site} summary={s} units={units} lastDay={days[0]?.logged_on ?? ''} />
        ))}

        {days.length > 0 && (
          <div className="entry-sub" style={{ paddingTop: 10, borderTop: '1px solid var(--rule)' }}>
            <button
              className="btn-ghost"
              style={{ minHeight: 0, padding: 0, fontSize: 'inherit' }}
              aria-expanded={showDays}
              onClick={() => setShowDays((v) => !v)}
            >
              {showDays ? 'done' : `${days.length} ${days.length === 1 ? 'day' : 'days'} · edit`}
            </button>
          </div>
        )}

        {showDays &&
          days.map((d) => (
            <div className="entry" key={d.logged_on} style={{ paddingLeft: 12 }}>
              <button
                className="entry-edit"
                aria-label={`Edit measurements from ${d.logged_on}`}
                onClick={() => edit(d)}
              >
                <span className="entry-name">
                  {friendlyDate(d.logged_on)}
                  {d.logged_on === date && existing ? (
                    <span className="entry-sub"> · editing</span>
                  ) : null}
                </span>
                <span className="entry-sub" style={{ whiteSpace: 'normal' }}>
                  {dayLine(d, units)}
                </span>
              </button>
              <button
                className="btn-danger"
                aria-label={`Delete measurements from ${d.logged_on}`}
                onClick={() => confirmDelete(d)}
              >
                ×
              </button>
            </div>
          ))}
        <ErrorNote error={remove.error} />
      </div>

      <div className="card" ref={formRef}>
        <h2>{existing ? 'Edit measurements' : 'Log measurements'}</h2>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="m-date">Date</label>
            <input
              id="m-date"
              type="date"
              value={date}
              max={todayStr()}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </div>
        </div>

        {FORM_GROUPS.map((g) => (
          <fieldset key={g.title} style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="stat-label" style={{ padding: 0, marginBottom: 8 }}>
              {g.title}
            </legend>
            <div className="grid-2">
              {g.sites.map((site) => {
                const last = sites.find((s) => s.site === site)?.latest;
                return (
                  <div className="field" key={site}>
                    <label htmlFor={`m-${site}`}>
                      {LABELS[site]} ({unit})
                    </label>
                    <input
                      id={`m-${site}`}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      // Last time's number as a guide, not a value: an untouched box is
                      // "not measured", never a copy of the previous reading.
                      placeholder={last ? String(displayLength(last.value_cm, units)) : ''}
                      value={draft[site] ?? ''}
                      onChange={(e) => setDraft((d) => ({ ...d, [site]: e.target.value }))}
                    />
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}

        <p className="entry-sub" style={{ margin: '0 0 14px' }}>
          Fill in only what you measured.
          {sites.length > 0 && " Grey numbers are last time's."}
        </p>

        <ErrorNote error={save.error} />
        <div className="btn-row" style={{ margin: 0 }}>
          {/* Back to today from editing a past day. */}
          {date !== todayStr() && (
            <button className="btn-ghost" onClick={() => setDate(todayStr())}>
              Cancel
            </button>
          )}
          <button
            className="btn-primary"
            disabled={filled === 0 || invalid || save.isPending}
            onClick={() => save.mutate()}
          >
            {/* Short labels: beside Cancel the button is half width, and two lines of
                label in a pill read badly. */}
            {save.isPending ? 'Saving…' : existing ? 'Update' : 'Save'}
          </button>
        </div>
      </div>

      {toast.node}
    </>
  );
}

/** "Waist 34.2 · Chest 41 · Left arm 14.8" for a day in the history list. */
function dayLine(day: MeasurementDay, units: UnitSystem): string {
  return (Object.entries(day.values) as [MeasurementSite, number][])
    .sort(([a], [b]) => FORM_ORDER.indexOf(a) - FORM_ORDER.indexOf(b))
    .map(([site, cm]) => `${LABELS[site]} ${displayLength(cm, units)}`)
    .join(' · ');
}

const FORM_ORDER = FORM_GROUPS.flatMap((g) => g.sites);

function SiteRow({
  summary,
  units,
  lastDay,
}: {
  summary: SiteSummary;
  units: UnitSystem;
  /** The most recent measuring day across all sites. */
  lastDay: string;
}) {
  const unit = lengthLabel(units);
  const { site, latest, previous, first } = summary;

  const parts: string[] = [];
  // A site skipped on the latest day is showing an older number; say how old.
  if (latest.logged_on !== lastDay || !previous) parts.push(friendlyDate(latest.logged_on));
  if (previous) parts.push(`${signed(latest.value_cm - previous.value_cm, units)} since last`);
  // "Overall" only adds something once there is a reading between the first and the last.
  if (previous && first.logged_on !== previous.logged_on) {
    parts.push(`${signed(latest.value_cm - first.value_cm, units)} overall`);
  }

  return (
    <div className="entry">
      <div className="entry-main">
        <div className="entry-name">{LABELS[site]}</div>
        <div className="entry-sub">{parts.join(' · ')}</div>
      </div>
      <div className="entry-value">
        {displayLength(latest.value_cm, units)}
        <span className="entry-sub"> {unit}</span>
      </div>
    </div>
  );
}
