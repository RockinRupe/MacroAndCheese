import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { ErrorNote, Spinner } from '../components/Feedback.js';

export default function Foods() {
  const [query, setQuery] = useState('');
  const { data, isLoading, error } = useQuery({
    queryKey: ['foods', 'library', query],
    queryFn: () => api.foods(query),
  });

  return (
    <>
      <header className="topbar">
        <h1>Foods</h1>
        <Link className="btn btn-primary" to="/foods/new">
          + New
        </Link>
      </header>

      <div className="btn-row" style={{ marginTop: 0 }}>
        <Link className="btn" to="/recipes">
          Recipes
        </Link>
      </div>

      <div className="search-wrap">
        <input
          type="search"
          placeholder="Search library…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search library"
        />
      </div>

      {isLoading && <Spinner />}
      <ErrorNote error={error} />

      {data?.length === 0 && (
        <div className="empty">
          Your library is empty. Add the things you eat often — most people repeat about
          fifty foods.
        </div>
      )}

      <div className="list">
        {data?.map((food) => (
          <Link key={food.id} className="result" to={`/foods/${food.id}/edit`}>
            <div className="entry-main">
              <div className="entry-name">
                {food.name}
                {food.brand ? <span className="muted"> · {food.brand}</span> : null}
              </div>
              <div className="entry-sub">
                {Math.round(food.kcal)} kcal · P {food.protein_g} · C {food.carb_g} · F{' '}
                {food.fat_g} <span className="muted">per 100 g</span>
              </div>
            </div>
            {(food.log_count ?? 0) > 0 && <span className="chip">{food.log_count}×</span>}
          </Link>
        ))}
      </div>
    </>
  );
}
