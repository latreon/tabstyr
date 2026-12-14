// The saved reports. Each takes one bound value: the first day to include.
export const REPORT_VIEWS = {
  overview: `
    WITH range AS (SELECT ? AS since),
         first_day AS (SELECT anon, MIN(day) AS day FROM events GROUP BY anon)
    SELECT COUNT(DISTINCT e.anon) AS users,
      (SELECT COUNT(*) FROM first_day WHERE day >= (SELECT since FROM range)) AS new_users,
      SUM(e.event = 'app_open') AS opens, SUM(e.event = 'session') AS sessions, SUM(e.event = 'click') AS clicks,
      SUM(e.event = 'error') AS errors, SUM(e.event = 'rage_click') AS rage_clicks, SUM(e.event = 'dead_click') AS dead_clicks
    FROM events e WHERE e.day >= (SELECT since FROM range)`,
  daily: `
    WITH first_day AS (SELECT anon, MIN(day) AS day FROM events GROUP BY anon)
    SELECT e.day AS day, COUNT(DISTINCT e.anon) AS users,
      COUNT(DISTINCT CASE WHEN f.day = e.day THEN e.anon END) AS new_users,
      SUM(e.event = 'app_open') AS opens, SUM(e.event = 'session') AS sessions, SUM(e.event = 'click') AS clicks,
      SUM(e.event = 'error') AS errors, SUM(e.event = 'rage_click') AS rage_clicks, SUM(e.event = 'dead_click') AS dead_clicks,
      SUM(e.event = 'app_open' AND e.surface = 'dashboard') AS opens_dashboard,
      SUM(e.event = 'app_open' AND e.surface = 'popup') AS opens_popup,
      SUM(e.event = 'app_open' AND e.surface = 'sidepanel') AS opens_sidepanel
    FROM events e JOIN first_day f ON f.anon = e.anon
    WHERE e.day >= ? GROUP BY e.day ORDER BY e.day`,
  // Each person's latest settings snapshot, one row per setting value.
  settings: `
    WITH latest AS (SELECT MAX(id) AS id FROM events WHERE event = 'settings' AND day >= ? GROUP BY anon)
    SELECT s.key AS setting, CASE s.type WHEN 'true' THEN 'on' WHEN 'false' THEN 'off' ELSE CAST(s.value AS TEXT) END AS value, COUNT(*) AS users
    FROM events e JOIN latest l ON l.id = e.id, json_each(e.props) s
    GROUP BY s.key, value`,
  // One row per event and dimension through json_each, because D1 allows only a few UNION terms.
  breakdown: `
    SELECT d.key AS dimension, d.value AS value, COUNT(*) AS total, COUNT(DISTINCT e.anon) AS users
    FROM events e, json_each(json_object(
      'surface', CASE WHEN e.event = 'click' THEN e.surface END,
      'event', e.event,
      'flow_result', CASE WHEN e.event = 'flow' AND json_extract(e.props, '$.step') <> 'start' THEN json_extract(e.props, '$.step') END,
      'load', CASE WHEN e.event = 'app_open' THEN json_extract(e.props, '$.load') END,
      'history', CASE WHEN e.event = 'app_open' THEN json_extract(e.props, '$.history') END,
      'weekday', CASE WHEN e.event = 'app_open' THEN strftime('%w', e.day) END,
      'session', CASE WHEN e.event = 'session' THEN json_extract(e.props, '$.length') END,
      'scroll', CASE WHEN e.event = 'session' THEN json_extract(e.props, '$.scroll') END,
      'first_after', CASE WHEN e.event = 'first_action' THEN json_extract(e.props, '$.after') END,
      'first_id', CASE WHEN e.event = 'first_action' THEN json_extract(e.props, '$.id') END,
      'error_code', CASE WHEN e.event = 'error' THEN json_extract(e.props, '$.code') END,
      'error_version', CASE WHEN e.event = 'error' THEN e.v END,
      'error_browser', CASE WHEN e.event = 'error' THEN e.browser END,
      'browser', e.browser,
      'os', e.os,
      'viewport', e.viewport,
      'lang', e.lang,
      'version', e.v)) d
    WHERE e.day >= ? AND d.value IS NOT NULL
    GROUP BY d.key, d.value`,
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
