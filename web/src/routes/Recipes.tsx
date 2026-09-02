import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type FoodRow } from '../api.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

export function RecipeList() {
  const { data, isLoading, error } = useQuery({ queryKey: ['recipes'], queryFn: api.recipes });

  return (
    <>
      <header className="topbar">
        <h1>Recipes</h1>
        <Link className="btn btn-primary" to="/recipes/new">
          + New
        </Link>
      </header>

      {isLoading && <Spinner />}
      <ErrorNote error={error} />

      {data?.length === 0 && (
        <div className="empty">
          No recipes yet. A recipe is a meal you build once — chili, overnight oats — and
          then log by the bowl instead of by the ingredient.
        </div>
      )}

      <div className="list">
        {data?.map((r) => (
          <Link key={r.id} className="result" to={`/recipes/${r.id}`}>
            <div className="entry-main">
              <div className="entry-name">{r.name}</div>
              <div className="entry-sub">
                {Math.round(r.per_serving.kcal)} kcal per serving · {r.servings} servings ·{' '}
                {r.items.length} ingredients
              </div>
            </div>
          </Link>
        ))}
      </div>

      <div className="btn-row">
        <Link className="btn" to="/foods">
          Back to foods
        </Link>
      </div>
    </>
  );
}

interface DraftItem {
  food_id: number;
  name: string;
  grams: string;
}

export function RecipeForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const existing = useQuery({
    queryKey: ['recipe', id],
    queryFn: () => api.recipe(Number(id)),
    enabled: editing,
  });

  const [name, setName] = useState('');
  const [servings, setServings] = useState('1');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [picking, setPicking] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Seed the form once the recipe arrives, without clobbering later edits.
  if (existing.data && !loaded) {
    setLoaded(true);
    setName(existing.data.name);
    setServings(String(existing.data.servings));
    setItems(
      existing.data.items.map((i) => ({
        food_id: i.food_id,
        name: i.name,
        grams: String(i.grams),
      })),
    );
  }

  const payload = {
    name: name.trim(),
    servings: Number(servings) || 1,
    items: items
      .map((i) => ({ food_id: i.food_id, grams: Number(i.grams) }))
      .filter((i) => i.grams > 0),
  };
  const valid = payload.name.length > 0 && payload.items.length > 0;

  const save = useMutation({
    mutationFn: () =>
      editing ? api.updateRecipe(Number(id), payload) : api.createRecipe(payload),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['recipes'] });
      void qc.invalidateQueries({ queryKey: ['recipe', String(r.id)] });
      navigate('/recipes');
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deleteRecipe(Number(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['recipes'] });
      navigate('/recipes');
    },
  });

  if (editing && existing.isLoading) return <Spinner />;

  return (
    <>
      <header className="topbar">
        <h1>{editing ? 'Edit recipe' : 'New recipe'}</h1>
        <Link className="btn-ghost" to="/recipes">
          Cancel
        </Link>
      </header>

      <div className="card">
        <div className="field">
          <label htmlFor="r-name">Name</label>
          <input id="r-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="r-servings">Servings this makes</label>
          <input
            id="r-servings"
            type="number"
            inputMode="decimal"
            step="any"
            value={servings}
            onChange={(e) => setServings(e.target.value)}
          />
        </div>
      </div>

      <div className="card">
        <h2>Ingredients</h2>

        {items.length === 0 && <p className="entry-sub">Nothing added yet.</p>}

        {items.map((item, idx) => (
          <div className="entry" key={`${item.food_id}-${idx}`}>
            <div className="entry-main">
              <div className="entry-name">{item.name}</div>
            </div>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={item.grams}
              aria-label={`Grams of ${item.name}`}
              style={{ width: 90 }}
              onChange={(e) =>
                setItems((cur) =>
                  cur.map((it, i) => (i === idx ? { ...it, grams: e.target.value } : it)),
                )
              }
            />
            <span className="entry-sub">g</span>
            <button
              className="btn-danger"
              aria-label={`Remove ${item.name}`}
              onClick={() => setItems((cur) => cur.filter((_, i) => i !== idx))}
            >
              ×
            </button>
          </div>
        ))}

        <button className="btn-ghost" style={{ width: '100%' }} onClick={() => setPicking(true)}>
          + Add ingredient
        </button>
      </div>

      {picking && (
        <FoodPicker
          onPick={(food) => {
            setItems((cur) => [
              ...cur,
              { food_id: food.id, name: food.name, grams: String(food.serving_grams) },
            ]);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}

      <ErrorNote error={save.error ?? remove.error} />

      <div className="btn-row">
        <button className="btn-primary" disabled={!valid || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? 'Saving…' : 'Save recipe'}
        </button>
      </div>

      {editing && (
        <div className="btn-row">
          <button className="btn-danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
            Delete recipe
          </button>
        </div>
      )}
    </>
  );
}

function FoodPicker({
  onPick,
  onClose,
}: {
  onPick: (food: FoodRow) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['foods', 'picker', q],
    queryFn: () => api.foods(q),
  });

  return (
    <div className="card">
      <div className="meal">
        <h3>Pick a food</h3>
        <button className="btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <input
        type="search"
        placeholder="Search…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
        aria-label="Search foods to add"
      />
      {isLoading && <Spinner />}
      {data?.map((food) => (
        <button
          key={food.id}
          className="result"
          style={{ paddingLeft: 0, paddingRight: 0 }}
          onClick={() => onPick(food)}
        >
          <div className="entry-main">
            <div className="entry-name">{food.name}</div>
            <div className="entry-sub">{Math.round(food.kcal)} kcal / 100 g</div>
          </div>
        </button>
      ))}
    </div>
  );
}

export function RecipeDetail() {
  const { id } = useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ['recipe', id],
    queryFn: () => api.recipe(Number(id)),
  });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorNote error={error} />;
  if (!data) return null;

  return (
    <>
      <header className="topbar">
        <h1>{data.name}</h1>
        <Link className="btn-ghost" to={`/recipes/${data.id}/edit`}>
          Edit
        </Link>
      </header>

      <div className="card">
        <h2>Per serving</h2>
        <div className="kcal-big">{Math.round(data.per_serving.kcal)}</div>
        <div className="entry-sub">
          {data.per_serving.grams} g · P {data.per_serving.protein_g} · C{' '}
          {data.per_serving.carb_g} · F {data.per_serving.fat_g}
        </div>
      </div>

      <div className="card">
        <h2>
          Whole batch · {data.total_grams} g · {Math.round(data.totals.kcal)} kcal
        </h2>
        {data.items.map((i) => (
          <div className="entry" key={i.id}>
            <div className="entry-main">
              <div className="entry-name">{i.name}</div>
              <div className="entry-sub">{i.grams} g</div>
            </div>
            <div className="entry-kcal">{Math.round(i.kcal)}</div>
          </div>
        ))}
      </div>

      <div className="btn-row">
        <Link className="btn btn-primary" to="/add">
          Log this
        </Link>
      </div>
    </>
  );
}
