-- Lifting splits. The PLAN is a living definition (edits stick); each logged workout stays a
-- snapshot of what was actually done. Presets are copied in as seed data and never read again.
-- No change to workouts / workout_sets: a planned session records its day in workouts.name.

CREATE TABLE splits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  preset     TEXT,
  is_active  INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
-- At most one active split, enforced by the database rather than by route code.
CREATE UNIQUE INDEX idx_splits_one_active ON splits (is_active) WHERE is_active = 1;

CREATE TABLE split_days (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  split_id INTEGER NOT NULL REFERENCES splits (id) ON DELETE CASCADE,
  name     TEXT    NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX idx_split_days_split ON split_days (split_id);

CREATE TABLE split_day_exercises (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  split_day_id INTEGER NOT NULL REFERENCES split_days (id) ON DELETE CASCADE,
  exercise_id  INTEGER NOT NULL REFERENCES exercises (id),
  position     INTEGER NOT NULL,
  target_sets  INTEGER NOT NULL DEFAULT 3 CHECK (target_sets > 0),
  target_reps  INTEGER NOT NULL DEFAULT 10 CHECK (target_reps > 0)
);
CREATE INDEX idx_split_day_exercises_day ON split_day_exercises (split_day_id);
