import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import Today from './routes/Today.js';
import AddFood from './routes/AddFood.js';
import Foods from './routes/Foods.js';
import FoodForm from './routes/FoodForm.js';
import SettingsPage from './routes/Settings.js';
import { RecipeDetail, RecipeForm, RecipeList } from './routes/Recipes.js';
import Body from './routes/Body.js';
import Splits from './routes/Splits.js';
import Train from './routes/Train.js';
import Trends from './routes/Trends.js';

function TabIcon({ name }: { name: 'today' | 'foods' | 'body' | 'train' | 'settings' }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (name === 'today') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 1 8.5 6.1" strokeWidth="3" />
      </svg>
    );
  }
  if (name === 'foods') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M4 4v16M4 4c2 0 3 1.5 3 4s-1 4-3 4" />
        <path d="M14 4c-2 2-2 6 0 8h6c0-4-1.5-7-3-8M17 12v8" />
      </svg>
    );
  }
  if (name === 'body') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M3 17 L8 11 L12 14 L16 7 L21 10" />
        <circle cx="21" cy="10" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  if (name === 'train') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
        <path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...common}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 2.6 7a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V1a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 17 2.6a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H23a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/add" element={<AddFood />} />
        <Route path="/foods" element={<Foods />} />
        <Route path="/foods/new" element={<FoodForm />} />
        <Route path="/foods/:id/edit" element={<FoodForm />} />
        <Route path="/recipes" element={<RecipeList />} />
        <Route path="/recipes/new" element={<RecipeForm />} />
        <Route path="/recipes/:id" element={<RecipeDetail />} />
        <Route path="/recipes/:id/edit" element={<RecipeForm />} />
        <Route path="/body" element={<Body />} />
        <Route path="/train" element={<Train />} />
        <Route path="/splits" element={<Splits />} />
        <Route path="/trends" element={<Trends />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <nav className="tabs">
        <NavLink to="/" end>
          <TabIcon name="today" />
          Today
        </NavLink>
        <NavLink to="/foods">
          <TabIcon name="foods" />
          Foods
        </NavLink>
        <NavLink to="/train">
          <TabIcon name="train" />
          Train
        </NavLink>
        <NavLink to="/body">
          <TabIcon name="body" />
          Body
        </NavLink>
        <NavLink to="/settings">
          <TabIcon name="settings" />
          Settings
        </NavLink>
      </nav>
    </div>
  );
}
