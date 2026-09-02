import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type FoodRow, type Recipe, type UsdaHit } from '../api.js';
import { MEALS, scaleMacros, servingsToGrams, todayStr, type Meal } from '@shared/index.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

/** Debounce so a fast typist does not fire a request per keystroke. */
function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** What the quantity sheet is logging: a library food or a saved recipe. */
type Subject =
  | { kind: 'food'; food: FoodRow }
  | { kind: 'recipe'; recipe: Recipe };

export default function AddFood() {
  const [params] = useSearchParams();
  const date = params.get('date') ?? todayStr();
  const initialMeal = (params.get('meal') as Meal | null) ?? guessMeal();

  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<Subject | null>(null);
  const debounced = useDebounced(query);
  const typing = debounced.trim().length > 0;

  const frequent = useQuery({
    queryKey: ['foods', 'frequent'],
    queryFn: api.frequentFoods,
    enabled: !typing,
  });

  const search = useQuery({
    queryKey: ['foods', 'search', debounced],
    queryFn: () => api.foods(debounced),
    enabled: typing,
  });

  const recipes = useQuery({ queryKey: ['recipes'], queryFn: api.recipes });

  /**
   * ?food=<id> opens the quantity sheet directly — how the flow returns from a USDA
   * import, so importing lands you on the amount step rather than back at a search box.
   */
  const preselectId = Number(params.get('food')) || null;
  const preselect = useQuery({
    queryKey: ['food', preselectId],
    queryFn: () => api.food(preselectId!),
    enabled: preselectId !== null,
  });

  useEffect(() => {
    if (preselect.data && !subject) {
      setSubject({ kind: 'food', food: preselect.data as FoodRow });
    }
  }, [preselect.data, subject]);

  const usdaStatus = useQuery({ queryKey: ['usda', 'status'], queryFn: api.usdaStatus });

  /**
   * USDA is searched only once the library search has come back with nothing useful, and
   * only past 3 characters. It is a remote call against a rate-limited key — the library
   * you actually eat from should always answer first and instantly.
   */
  const usdaEnabled =
    typing &&
    debounced.trim().length >= 3 &&
    usdaStatus.data?.configured === true &&
    search.isSuccess;

  const usda = useQuery({
    queryKey: ['usda', 'search', debounced],
    queryFn: () => api.usdaSearch(debounced),
    enabled: usdaEnabled,
    retry: 0,
  });

  const active = typing ? search : frequent;
  const foods = active.data ?? [];
  const matchingRecipes = (recipes.data ?? []).filter((r) =>
    typing ? r.name.toLowerCase().includes(debounced.trim().toLowerCase()) : true,
  );
  const nothingLocal = foods.length === 0 && matchingRecipes.length === 0;

  return (
    <>
      <header className="topbar">
        <h1>Add food</h1>
        <Link className="btn-ghost" to={`/?date=${date}`}>
          Cancel
        </Link>
      </header>

      <div className="search-wrap">
        <input
          type="search"
          placeholder="Search your foods…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
          aria-label="Search foods"
        />
      </div>

      {subject && (
        <QuantitySheet
          subject={subject}
          date={date}
          initialMeal={initialMeal}
          onClose={() => setSubject(null)}
        />
      )}

      {active.isLoading && <Spinner />}
      <ErrorNote error={active.error} />

      {!active.isLoading && nothingLocal && !usdaEnabled && (
        <div className="empty">
          {typing ? (
            <>
              Nothing in your library matching “{debounced.trim()}”.
              <br />
              <Link
                to={`/foods/new?name=${encodeURIComponent(debounced.trim())}&date=${date}`}
                style={{ color: 'var(--accent)' }}
              >
                Create it
              </Link>
              {usdaStatus.data?.configured === false && (
                <>
                  {' '}
                  ·{' '}
                  <Link to="/settings" style={{ color: 'var(--accent)' }}>
                    turn on USDA search
                  </Link>
                </>
              )}
            </>
          ) : (
            <>
              Your library is empty.
              <br />
              <Link to={`/foods/new?date=${date}`} style={{ color: 'var(--accent)' }}>
                Add your first food
              </Link>
            </>
          )}
        </div>
      )}

      <div className="list">
        {matchingRecipes.map((r) => (
          <button
            key={`r${r.id}`}
            className="result"
            onClick={() => setSubject({ kind: 'recipe', recipe: r })}
          >
            <div className="entry-main">
              <div className="entry-name">{r.name}</div>
              <div className="entry-sub">
                {Math.round(r.per_serving.kcal)} kcal per serving · {r.items.length} ingredients
              </div>
            </div>
            <span className="chip">recipe</span>
          </button>
        ))}

        {foods.map((food) => (
          <button
            key={`f${food.id}`}
            className="result"
            onClick={() => setSubject({ kind: 'food', food })}
          >
            <div className="entry-main">
              <div className="entry-name">
                {food.name}
                {food.brand ? <span className="muted"> · {food.brand}</span> : null}
              </div>
              <div className="entry-sub">
                {Math.round(food.kcal)} kcal / 100 g · {food.serving_label}{' '}
                {food.serving_grams} g
              </div>
            </div>
            {(food.log_count ?? 0) > 0 && <span className="chip">{food.log_count}×</span>}
          </button>
        ))}
      </div>

      {usdaEnabled && <UsdaResults query={debounced} result={usda} date={date} />}

      {(foods.length > 0 || matchingRecipes.length > 0) && (
        <div className="btn-row">
          <Link className="btn" to={`/foods/new?date=${date}`}>
            + New food
          </Link>
        </div>
      )}
    </>
  );
}

function UsdaResults({
  query,
  result,
  date,
}: {
  query: string;
  result: ReturnType<typeof useQuery<UsdaHit[]>>;
  date: string;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const importFood = useMutation({
    mutationFn: (fdcId: string) => api.importUsda(fdcId),
    onSuccess: (food) => {
      void qc.invalidateQueries({ queryKey: ['foods'] });
      // Straight into the quantity step: importing is a means to logging, not the goal.
      navigate(`/add?date=${date}&food=${food.id}`);
    },
  });

  return (
    <>
      <div className="card" style={{ paddingBottom: 6 }}>
        <h2 style={{ margin: 0 }}>USDA database</h2>
      </div>

      {result.isLoading && <Spinner />}
      <ErrorNote error={result.error} />

      {result.isSuccess && result.data.length === 0 && (
        <div className="empty">Nothing in USDA for “{query}” either.</div>
      )}

      <div className="list">
        {result.data?.map((hit) => (
          <button
            key={hit.fdc_id}
            className="result"
            onClick={() => importFood.mutate(hit.fdc_id)}
            disabled={importFood.isPending}
          >
            <div className="entry-main">
              <div className="entry-name">
                {hit.name}
                {hit.brand ? <span className="muted"> · {hit.brand}</span> : null}
              </div>
              <div className="entry-sub">
                {Math.round(hit.kcal)} kcal / 100 g · P {hit.protein_g} · C {hit.carb_g} · F{' '}
                {hit.fat_g}
              </div>
            </div>
            <span className="chip">{hit.imported ? 'saved' : 'import'}</span>
          </button>
        ))}
      </div>
      <ErrorNote error={importFood.error} />
    </>
  );
}

/** Meal guess from the clock, so the common case needs no extra tap. */
function guessMeal(now = new Date()): Meal {
  const h = now.getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snack';
}

function QuantitySheet({
  subject,
  date,
  initialMeal,
  onClose,
}: {
  subject: Subject;
  date: string;
  initialMeal: Meal;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [mode, setMode] = useState<'serving' | 'grams'>('serving');
  const [amount, setAmount] = useState('1');

  // A recipe's "serving" is the batch divided by its serving count; a food's is its
  // labelled serving weight. Both reduce to grams, which is all the log stores.
  const info =
    subject.kind === 'food'
      ? {
          name: subject.food.name,
          servingGrams: subject.food.serving_grams,
          servingLabel: subject.food.serving_label,
          per100g: subject.food,
        }
      : {
          name: subject.recipe.name,
          servingGrams: subject.recipe.per_serving.grams,
          servingLabel: 'serving',
          per100g: scaleMacros(
            subject.recipe.totals,
            (100 / (subject.recipe.total_grams || 100)) * 100,
          ),
        };

  const grams = useMemo(() => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return mode === 'serving' ? servingsToGrams(n, info.servingGrams) : n;
  }, [amount, mode, info.servingGrams]);

  const preview = scaleMacros(info.per100g, grams);

  const add = useMutation({
    mutationFn: () =>
      api.addLog({
        logged_on: date,
        meal,
        grams,
        ...(subject.kind === 'food'
          ? { food_id: subject.food.id }
          : { recipe_id: subject.recipe.id }),
      }),
    onSuccess: (day) => {
      qc.setQueryData(['day', date], day);
      void qc.invalidateQueries({ queryKey: ['foods'] });
      navigate(`/?date=${date}`);
    },
  });

  return (
    <div className="card">
      <h2>{info.name}</h2>

      <div className="field">
        <label htmlFor="meal">Meal</label>
        <select id="meal" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
          {MEALS.map((m) => (
            <option key={m} value={m}>
              {m[0]!.toUpperCase() + m.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid-2">
        <div className="field">
          <label htmlFor="amount">Amount</label>
          <input
            id="amount"
            type="number"
            inputMode="decimal"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="mode">Unit</label>
          <select
            id="mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'serving' | 'grams')}
          >
            <option value="serving">
              {info.servingLabel} ({info.servingGrams} g)
            </option>
            <option value="grams">grams</option>
          </select>
        </div>
      </div>

      <div className="entry-sub" style={{ marginBottom: 10 }}>
        {grams > 0 ? (
          <>
            {grams} g · <b>{Math.round(preview.kcal)} kcal</b> · P {preview.protein_g} · C{' '}
            {preview.carb_g} · F {preview.fat_g}
          </>
        ) : (
          'Enter an amount'
        )}
      </div>

      <ErrorNote error={add.error} />

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          className="btn-primary"
          style={{ flex: 2 }}
          disabled={!grams || add.isPending}
          onClick={() => add.mutate()}
        >
          {add.isPending ? 'Adding…' : 'Add'}
        </button>
        <button style={{ flex: 1 }} onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}
