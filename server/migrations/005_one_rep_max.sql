-- Tested one-rep maxes, typed in by hand after an actual attempt.
--
-- Deliberately not the e1rm that `server/src/routes/training.ts` derives from logged sets.
-- That one exists to rank sets against each other so a PR at 5 reps is comparable with one
-- at 3, and its header says it is never to be presented as a number to go and attempt.
-- This table is the opposite: nothing computes it, nothing writes to it but the owner, and
-- it holds what was actually pulled for a single.
CREATE TABLE one_rep_max (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  exercise_id INTEGER NOT NULL REFERENCES exercises (id),
  tested_on   TEXT    NOT NULL,
  weight_kg   REAL    NOT NULL CHECK (weight_kg > 0),
  note        TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  -- One max per lift per day, mirroring weight_log: re-entering corrects the day rather
  -- than stacking a second attempt nobody can tell apart afterwards.
  UNIQUE (exercise_id, tested_on)
);
CREATE INDEX idx_1rm_exercise ON one_rep_max (exercise_id, tested_on DESC);

-- Which lifts get a max tracked, and the order they are shown in. One column carries both
-- facts: 0 is untracked, and 1..n is the position on screen. A plain boolean would have left
-- the order to exercises.id, which is seed order and differs between a database built today
-- and one built from an earlier revision of 002 — the same four lifts would then list
-- differently on the phone than in the tests.
ALTER TABLE exercises ADD COLUMN rm_order INTEGER NOT NULL DEFAULT 0;

-- The big four, in the order they are spoken: squat, bench, deadlift are the powerlifting
-- three that make up a total, and the press rides along without counting towards the club.
UPDATE exercises SET rm_order = 1 WHERE name = 'Back Squat';
UPDATE exercises SET rm_order = 2 WHERE name = 'Bench Press';
UPDATE exercises SET rm_order = 3 WHERE name = 'Deadlift';
UPDATE exercises SET rm_order = 4 WHERE name = 'Overhead Press';
