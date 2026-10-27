-- Rep ranges on a planned lift, plus the handful of lifts the revised PPL+UL preset needs.
--
-- target_reps stays the number a seeded session starts at (the bottom of the range, the rep
-- count you are committing to); target_reps_max is NULL for a flat target like 3x10 and holds
-- the top of the range otherwise, so "3 sets, 6-10 reps" survives into the plan instead of
-- being flattened to a single number on the way in.
ALTER TABLE split_day_exercises ADD COLUMN target_reps_max INTEGER;

-- Named as the rest of the library is: the equipment qualifier leads, and the canonical
-- spelling here is what split presets reference by exact name.
INSERT OR IGNORE INTO exercises (name, category) VALUES
  ('Low Cable Fly Crossover',   'cable'),
  ('Cable Crunch',              'cable'),
  ('Dumbbell Triceps Extension','dumbbell'),
  ('Glute Ham Raise',           'bodyweight');
