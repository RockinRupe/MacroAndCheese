-- When in the day a weigh-in was taken, and on which scale.
--
-- Both matter for reading the number: an evening weigh-in carries the day's food and water,
-- and two scales routinely disagree by a kilo or more, so a jump on the day you switched
-- scales is the scale, not you.
--
-- Both are nullable. Rows logged before this migration have neither, and inventing a time or
-- a scale for them would be worse than admitting it was not recorded.
--
-- Still one weigh-in per day (logged_on stays UNIQUE): the trend line is built from one point
-- a day, and the time records *when* that point was taken rather than allowing several.

-- 'HH:MM', 24-hour, local time — the same local-time rule as logged_on.
ALTER TABLE weight_log ADD COLUMN logged_time TEXT
  CHECK (logged_time IS NULL OR logged_time GLOB '[0-2][0-9]:[0-5][0-9]');

-- Free text, named by the owner ('Home', 'Gym', 'Doctor'). The picker offers the names
-- already used, so the list grows from history rather than needing its own table.
ALTER TABLE weight_log ADD COLUMN scale TEXT;
