// The saved reports. Each takes one bound value: the first day to include.
export const REPORT_VIEWS = {
  retention: `
    WITH first_day AS (SELECT anon, MIN(day) AS cohort FROM events GROUP BY anon),
         active AS (SELECT DISTINCT anon, day FROM events)
    SELECT f.cohort AS cohort, COUNT(*) AS users,
      SUM(EXISTS (SELECT 1 FROM active a WHERE a.anon = f.anon AND a.day = date(f.cohort, '+1 day'))) AS day1,
      SUM(EXISTS (SELECT 1 FROM active a WHERE a.anon = f.anon AND a.day = date(f.cohort, '+7 day'))) AS day7
    FROM first_day f WHERE f.cohort >= ? GROUP BY f.cohort ORDER BY f.cohort`,
  features: `
    SELECT json_extract(props, '$.id') AS element, surface, COUNT(*) AS clicks, COUNT(DISTINCT anon) AS users
    FROM events WHERE event = 'click' AND day >= ? GROUP BY element, surface ORDER BY clicks DESC LIMIT 100`,
  attention: `
    SELECT event, json_extract(props, '$.id') AS element, json_extract(props, '$.time') AS time, COUNT(*) AS total
    FROM events WHERE event IN ('hover', 'view') AND day >= ? GROUP BY event, element, time ORDER BY total DESC LIMIT 200`,
  funnels: `
    SELECT json_extract(props, '$.flow') AS flow, json_extract(props, '$.step') AS step, COUNT(*) AS total, COUNT(DISTINCT anon) AS users
    FROM events WHERE event = 'flow' AND day >= ? GROUP BY flow, step ORDER BY flow, step`,
  repeated: `
    SELECT event, json_extract(props, '$.id') AS element, COUNT(*) AS total, COUNT(DISTINCT anon) AS users
    FROM events WHERE event IN ('rage_click', 'dead_click') AND day >= ? GROUP BY event, element ORDER BY total DESC LIMIT 100`,
  errors: `
    SELECT json_extract(props, '$.code') AS code, v, browser, COUNT(*) AS total, COUNT(DISTINCT anon) AS users
    FROM events WHERE event = 'error' AND day >= ? GROUP BY code, v, browser ORDER BY total DESC LIMIT 100`,
  load: `
    SELECT json_extract(props, '$.history') AS history, json_extract(props, '$.load') AS load, COUNT(*) AS total
    FROM events WHERE event = 'app_open' AND day >= ? GROUP BY history, load ORDER BY history, load`,
} as const;

export type ReportView = keyof typeof REPORT_VIEWS;
