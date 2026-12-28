-- The rest of the demo library's dumbbell lifts: the ones 007 missed because their names there
-- do not say "dumbbell". Three are renamed here. Its "Seated Calf Raise" would clash with the
-- machine lift already in this library, a bare "Floor Press" reads as the barbell one, and its
-- "Dead Bug Weighted" is turned round. Separate from 007 because an applied migration is never
-- edited. NOCASE for the reason given there.
WITH lifts (name) AS (
  VALUES
    ('Front-Foot-Elevated Split Squat'),
    ('Machine Goblet Sissy Squat'),
    ('Tate Press'),
    ('Arnold Press'),
    ('Lying Single Arm Lateral Raise'),
    ('Single Arm Incline Lateral Raise'),
    ('Lateral Raise to Front Raise'),
    ('Alternating Hammer Curl'),
    ('Cross-Body Hammer Curl'),
    ('Zottman Curl'),
    ('Single-Arm Tricep Extension'),
    ('Loaded Wrist Flexor Eccentric'),
    ('Loaded Wrist Extensor Eccentric'),
    ('Controlled Forearm Pronation Supination'),
    ('Side Plank Lateral Raise'),
    ('Devil Press'),
    ('Man Maker'),
    ('Dumbbell Seated Calf Raise'),
    ('Dumbbell Floor Press'),
    ('Weighted Dead Bug')
)
INSERT INTO exercises (name, category)
SELECT name, 'dumbbell' FROM lifts
 WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.name = lifts.name COLLATE NOCASE);
