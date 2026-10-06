-- The common lifts, so the library is usable the first time you open Train.
--
-- OR IGNORE because `exercises.name` is UNIQUE: this skips anything already entered by hand
-- (Back Squat and Bench Press were) rather than failing the migration. Categories are limited
-- to the six the table's CHECK allows.
--
-- Names are the canonical ones. SQLite's UNIQUE on this column is case-sensitive, so adding
-- "back squat" later would create a second row — POST /api/exercises guards against that with
-- COLLATE NOCASE, and nothing here should be renamed to a different case.
INSERT OR IGNORE INTO exercises (name, category) VALUES
  ('Back Squat',               'barbell'),
  ('Front Squat',              'barbell'),
  ('Deadlift',                 'barbell'),
  ('Romanian Deadlift',        'barbell'),
  ('Sumo Deadlift',            'barbell'),
  ('Bench Press',              'barbell'),
  ('Incline Bench Press',      'barbell'),
  ('Close-Grip Bench Press',   'barbell'),
  ('Overhead Press',           'barbell'),
  ('Push Press',               'barbell'),
  ('Barbell Row',              'barbell'),
  ('Barbell Hip Thrust',       'barbell'),
  ('Barbell Curl',             'barbell'),
  ('Good Morning',             'barbell'),
  ('Power Clean',              'barbell'),

  ('Dumbbell Bench Press',     'dumbbell'),
  ('Incline Dumbbell Press',   'dumbbell'),
  ('Dumbbell Shoulder Press',  'dumbbell'),
  ('Dumbbell Row',             'dumbbell'),
  ('Dumbbell Curl',            'dumbbell'),
  ('Hammer Curl',              'dumbbell'),
  ('Lateral Raise',            'dumbbell'),
  ('Dumbbell Fly',             'dumbbell'),
  ('Dumbbell Lunge',           'dumbbell'),
  ('Bulgarian Split Squat',    'dumbbell'),
  ('Goblet Squat',             'dumbbell'),
  ('Dumbbell Shrug',           'dumbbell'),
  ('Dumbbell Skull Crusher',   'dumbbell'),

  ('Leg Press',                'machine'),
  ('Leg Extension',            'machine'),
  ('Leg Curl',                 'machine'),
  ('Hack Squat',               'machine'),
  ('Chest Press Machine',      'machine'),
  ('Shoulder Press Machine',   'machine'),
  ('Pec Deck',                 'machine'),
  ('Seated Calf Raise',        'machine'),

  ('Lat Pulldown',             'cable'),
  ('Seated Cable Row',         'cable'),
  ('Cable Tricep Pushdown',    'cable'),
  ('Cable Fly',                'cable'),
  ('Face Pull',                'cable'),
  ('Cable Curl',               'cable'),
  ('Straight-Arm Pulldown',    'cable'),

  ('Pull-Up',                  'bodyweight'),
  ('Chin-Up',                  'bodyweight'),
  ('Dip',                      'bodyweight'),
  ('Push-Up',                  'bodyweight'),
  ('Inverted Row',             'bodyweight'),
  ('Walking Lunge',            'bodyweight'),
  ('Hanging Leg Raise',        'bodyweight'),
  ('Plank',                    'bodyweight'),
  ('Back Extension',           'bodyweight'),
  ('Standing Calf Raise',      'bodyweight');
