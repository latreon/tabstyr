-- One row per event. There is no column for an IP address, a site, a URL or a title.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  anon TEXT NOT NULL,
  v TEXT NOT NULL,
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  lang TEXT NOT NULL,
  viewport TEXT NOT NULL,
  surface TEXT NOT NULL,
  event TEXT NOT NULL,
  props TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_day ON events (day);
CREATE INDEX IF NOT EXISTS events_anon_day ON events (anon, day);
CREATE INDEX IF NOT EXISTS events_event_day ON events (event, day);
