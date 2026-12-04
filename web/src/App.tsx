import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import SettingsPage from './routes/Settings.js';
import Body from './routes/Body.js';
import Splits from './routes/Splits.js';
import Train from './routes/Train.js';
import Trends from './routes/Trends.js';

/**
 * One outline set, drawn on a 24px grid at a 1.6px stroke so the three read as a family:
 * a loaded barbell for Train, a bathroom scale for Body (it is where the weigh-in lives),
 * and sliders for Settings — preferences you adjust, which a 16-tooth gear at 24px only
 * hinted at.
 */
function TabIcon({ name }: { name: 'train' | 'body' | 'settings' }) {
  const common = {
    viewBox: '0 0 24 24',
    'aria-hidden': true,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (name === 'train') {
    return (
      <svg {...common}>
        <path d="M7.5 12h9" />
        <rect x="4.5" y="6.5" width="3" height="11" rx="1" />
        <rect x="16.5" y="6.5" width="3" height="11" rx="1" />
        <path d="M2.5 10v4M21.5 10v4" />
      </svg>
    );
  }
  if (name === 'body') {
    return (
      <svg {...common}>
        <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
        <path d="M8 10.5a4 4 0 0 1 8 0" />
        <path d="M12 10.5l1.8-2.3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  );
}

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Navigate to="/train" replace />} />
        <Route path="/body" element={<Body />} />
        <Route path="/train" element={<Train />} />
        <Route path="/splits" element={<Splits />} />
        <Route path="/trends" element={<Trends />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/train" replace />} />
      </Routes>

      <nav className="tabs">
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
