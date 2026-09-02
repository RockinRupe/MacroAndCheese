import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api.js';
import { kcalFromMacros, round1 } from '@shared/index.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

type Basis = 'serving' | '100g';

interface FormState {
  name: string;
  brand: string;
  serving_label: string;
  serving_grams: string;
  kcal: string;
  protein_g: string;
  carb_g: string;
  fat_g: string;
  fiber_g: string;
}

const EMPTY: FormState = {
  name: '',
  brand: '',
  serving_label: 'serving',
  serving_grams: '',
  kcal: '',
  protein_g: '',
  carb_g: '',
  fat_g: '',
  fiber_g: '',
};

const num = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

export default function FoodForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const editing = Boolean(id);

  /**
   * US nutrition labels state everything PER SERVING, but the database stores per 100 g.
   * Making you do that arithmetic by hand is where wrong data comes from, so the form
   * offers both bases and converts on save.
   */
  const [basis, setBasis] = useState<Basis>('serving');
  const [form, setForm] = useState<FormState>({
    ...EMPTY,
    name: params.get('name') ?? '',
  });

  const existing = useQuery({
    queryKey: ['food', id],
    queryFn: () => api.food(Number(id)),
    enabled: editing,
  });

  useEffect(() => {
    const f = existing.data;
    if (!f) return;
    // Stored values are per 100 g, so open the editor on that basis to show them as-is.
    setBasis('100g');
    setForm({
      name: f.name,
      brand: f.brand ?? '',
      serving_label: f.serving_label,
      serving_grams: String(f.serving_grams),
      kcal: String(f.kcal),
      protein_g: String(f.protein_g),
      carb_g: String(f.carb_g),
      fat_g: String(f.fat_g),
      fiber_g: String(f.fiber_g),
    });
  }, [existing.data]);

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const servingGrams = num(form.serving_grams);

  /** Convert whatever basis was typed into the per-100g values the API expects. */
  const per100g = useMemo(() => {
    const factor = basis === '100g' || !servingGrams ? 1 : 100 / servingGrams;
    return {
      kcal: round1(num(form.kcal) * factor),
      protein_g: round1(num(form.protein_g) * factor),
      carb_g: round1(num(form.carb_g) * factor),
      fat_g: round1(num(form.fat_g) * factor),
      fiber_g: round1(num(form.fiber_g) * factor),
    };
  }, [form, basis, servingGrams]);

  // A label whose calories disagree with its own macros usually means a typo.
  const impliedKcal = kcalFromMacros(per100g);
  const mismatch =
    per100g.kcal > 0 && Math.abs(impliedKcal - per100g.kcal) > Math.max(25, per100g.kcal * 0.15);

  const valid = form.name.trim().length > 0 && servingGrams > 0;

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        brand: form.brand.trim() || null,
        serving_label: form.serving_label.trim() || 'serving',
        serving_grams: servingGrams,
        ...per100g,
      };
      return editing ? api.updateFood(Number(id), payload) : api.createFood(payload);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['foods'] });
      void qc.invalidateQueries({ queryKey: ['food', id] });
      const date = params.get('date');
      navigate(date ? `/add?date=${date}` : '/foods');
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteFood(Number(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['foods'] });
      navigate('/foods');
    },
  });

  if (editing && existing.isLoading) return <Spinner />;

  return (
    <>
      <header className="topbar">
        <h1>{editing ? 'Edit food' : 'New food'}</h1>
        <Link className="btn-ghost" to={params.get('date') ? `/add?date=${params.get('date')}` : '/foods'}>
          Cancel
        </Link>
      </header>

      <div className="card">
        <div className="field">
          <label htmlFor="name">Name</label>
          <input id="name" value={form.name} onChange={set('name')} autoFocus={!editing} />
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="brand">Brand (optional)</label>
            <input id="brand" value={form.brand} onChange={set('brand')} />
          </div>
          <div className="field">
            <label htmlFor="serving_label">Serving name</label>
            <input
              id="serving_label"
              value={form.serving_label}
              onChange={set('serving_label')}
              placeholder="cup, bar, breast"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="serving_grams">Serving weight (g)</label>
          <input
            id="serving_grams"
            type="number"
            inputMode="decimal"
            step="any"
            value={form.serving_grams}
            onChange={set('serving_grams')}
            placeholder="e.g. 170"
          />
        </div>
      </div>

      <div className="card">
        <h2>Nutrition</h2>

        <div className="field">
          <label htmlFor="basis">Values below are per</label>
          <select id="basis" value={basis} onChange={(e) => setBasis(e.target.value as Basis)}>
            <option value="serving">serving (as printed on the label)</option>
            <option value="100g">100 grams</option>
          </select>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="kcal">Calories</label>
            <input id="kcal" type="number" inputMode="decimal" step="any" value={form.kcal} onChange={set('kcal')} />
          </div>
          <div className="field">
            <label htmlFor="protein_g">Protein (g)</label>
            <input id="protein_g" type="number" inputMode="decimal" step="any" value={form.protein_g} onChange={set('protein_g')} />
          </div>
          <div className="field">
            <label htmlFor="carb_g">Carbs (g)</label>
            <input id="carb_g" type="number" inputMode="decimal" step="any" value={form.carb_g} onChange={set('carb_g')} />
          </div>
          <div className="field">
            <label htmlFor="fat_g">Fat (g)</label>
            <input id="fat_g" type="number" inputMode="decimal" step="any" value={form.fat_g} onChange={set('fat_g')} />
          </div>
          <div className="field">
            <label htmlFor="fiber_g">Fiber (g)</label>
            <input id="fiber_g" type="number" inputMode="decimal" step="any" value={form.fiber_g} onChange={set('fiber_g')} />
          </div>
        </div>

        {basis === 'serving' && servingGrams > 0 && (
          <p className="entry-sub" style={{ margin: 0 }}>
            Stored as {per100g.kcal} kcal · P {per100g.protein_g} · C {per100g.carb_g} · F{' '}
            {per100g.fat_g} per 100 g
          </p>
        )}

        {mismatch && (
          <p className="error">
            Heads up: those macros work out to about {Math.round(impliedKcal)} kcal, not{' '}
            {Math.round(per100g.kcal)}. Worth double-checking the label.
          </p>
        )}
      </div>

      <ErrorNote error={save.error ?? remove.error} />

      <div className="btn-row">
        <button
          className="btn-primary"
          disabled={!valid || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>

      {editing && (
        <div className="btn-row">
          <button className="btn-danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
            Delete food
          </button>
        </div>
      )}
      {editing && (
        <p className="empty" style={{ paddingTop: 0 }}>
          Editing changes future logs only — days you already logged keep the numbers they
          were recorded with.
        </p>
      )}
    </>
  );
}
