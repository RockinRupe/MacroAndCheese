-- Storage conventions, applied without exception:
--   * Food macros are stored PER 100 GRAMS. Never per serving.
--   * Weights are kg, lengths cm, distances km. Imperial exists only at the display edge.
--   * Dates are 'YYYY-MM-DD' in LOCAL time, so a 9pm meal lands on the right day.

CREATE TABLE foods (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  brand         TEXT,
  serving_label TEXT    NOT NULL DEFAULT 'serving',
  serving_grams REAL    NOT NULL CHECK (serving_grams > 0),
  kcal          REAL    NOT NULL DEFAULT 0 CHECK (kcal >= 0),
  protein_g     REAL    NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  carb_g        REAL    NOT NULL DEFAULT 0 CHECK (carb_g >= 0),
  fat_g         REAL    NOT NULL DEFAULT 0 CHECK (fat_g >= 0),
  fiber_g       REAL    NOT NULL DEFAULT 0 CHECK (fiber_g >= 0),
  source        TEXT    NOT NULL DEFAULT 'manual'
                        CHECK (source IN ('manual', 'usda', 'recipe')),
  fdc_id        TEXT,
  is_archived   INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_foods_name ON foods (name);
CREATE UNIQUE INDEX idx_foods_fdc ON foods (fdc_id) WHERE fdc_id IS NOT NULL;

CREATE TABLE recipes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  note       TEXT,
  servings   REAL    NOT NULL DEFAULT 1 CHECK (servings > 0),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE recipe_items (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  food_id   INTEGER NOT NULL REFERENCES foods (id),
  grams     REAL    NOT NULL CHECK (grams > 0)
);
CREATE INDEX idx_recipe_items_recipe ON recipe_items (recipe_id);

-- The macro columns here are a SNAPSHOT taken at log time, deliberately denormalized.
-- Correcting a food's macros next year must not silently rewrite last March's totals.
-- food_id/recipe_id survive only as a soft reference for "log this again".
CREATE TABLE food_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  logged_on  TEXT    NOT NULL,
  meal       TEXT    NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id    INTEGER REFERENCES foods (id),
  recipe_id  INTEGER REFERENCES recipes (id),
  label      TEXT    NOT NULL,
  grams      REAL    NOT NULL CHECK (grams > 0),
  kcal       REAL    NOT NULL DEFAULT 0,
  protein_g  REAL    NOT NULL DEFAULT 0,
  carb_g     REAL    NOT NULL DEFAULT 0,
  fat_g      REAL    NOT NULL DEFAULT 0,
  fiber_g    REAL    NOT NULL DEFAULT 0,
  note       TEXT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK ((food_id IS NULL) <> (recipe_id IS NULL))
);
CREATE INDEX idx_food_log_date ON food_log (logged_on);
CREATE INDEX idx_food_log_food ON food_log (food_id);

CREATE TABLE weight_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  logged_on   TEXT    NOT NULL UNIQUE,
  weight_kg   REAL    NOT NULL CHECK (weight_kg > 0),
  bodyfat_pct REAL    CHECK (bodyfat_pct IS NULL OR bodyfat_pct > 0),
  note        TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE measurements (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  logged_on TEXT NOT NULL,
  site      TEXT NOT NULL,
  value_cm  REAL NOT NULL CHECK (value_cm > 0),
  UNIQUE (logged_on, site)
);

CREATE TABLE exercises (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE,
  category    TEXT    NOT NULL DEFAULT 'other'
                      CHECK (category IN ('barbell','dumbbell','machine','cable','bodyweight','other')),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1))
);

CREATE TABLE workouts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  performed_on TEXT    NOT NULL,
  name         TEXT,
  note         TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_workouts_date ON workouts (performed_on);

CREATE TABLE workout_sets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id  INTEGER NOT NULL REFERENCES workouts (id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises (id),
  position    INTEGER NOT NULL DEFAULT 0,
  reps        INTEGER NOT NULL CHECK (reps > 0),
  weight_kg   REAL    NOT NULL DEFAULT 0 CHECK (weight_kg >= 0),
  rpe         REAL    CHECK (rpe IS NULL OR (rpe >= 1 AND rpe <= 10)),
  is_warmup   INTEGER NOT NULL DEFAULT 0 CHECK (is_warmup IN (0, 1))
);
CREATE INDEX idx_sets_workout ON workout_sets (workout_id);
CREATE INDEX idx_sets_exercise ON workout_sets (exercise_id);

CREATE TABLE cardio_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  performed_on TEXT    NOT NULL,
  activity     TEXT    NOT NULL,
  duration_min REAL    NOT NULL CHECK (duration_min > 0),
  distance_km  REAL,
  kcal         REAL,
  note         TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_cardio_date ON cardio_log (performed_on);

-- Date-effective rather than a single mutable row: raising your target in June must not
-- retroactively recolour May as a failure.
CREATE TABLE targets (
  effective_from TEXT PRIMARY KEY,
  kcal           REAL NOT NULL DEFAULT 0,
  protein_g      REAL NOT NULL DEFAULT 0,
  carb_g         REAL NOT NULL DEFAULT 0,
  fat_g          REAL NOT NULL DEFAULT 0
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT INTO settings (key, value) VALUES
  ('units', 'imperial'),
  ('week_starts_on', 'sunday');
