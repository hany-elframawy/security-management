# Security management all in one

A web application for security incident management: incident reporting, live
statistics, and formal report output.

**Status: shell, v0.2.0.** The frame is complete and the Theft Incident form is
built with the field list the client approved (36 fields across 10 sections,
including a repeatable people block and a repeatable items table with a running total).
Sabotage incident and Fire incident stay as placeholders until their fields are
agreed. Saving is disabled on every form: nothing is written to a server or to
the browser until the incident schema and its access rules are settled.

## Sections

| Section | What it does |
| --- | --- |
| Home | Every section as a button. |
| Security incident report | Theft Incident (built), Sabotage incident and Fire incident (fields pending). |
| Dashboard | Live counts: totals, by type, by month, by status, recent records. |
| Individual report | One incident as a formal report, printable or saved as PDF. |
| Statistical report | Period statistics by type, status and month, printable or saved as PDF. |

## Running it

Static site, no build step, no dependencies. Open `index.html`, or serve the
folder with any static file server.

## Data

No database is connected yet. Nothing is stored on a server and nothing is
written to the browser: saving is closed in the data layer until the incident
schema and its access rules are agreed.

The dashboard and reports compute real figures from the active data source, so
they read zero while no records exist. **Show sample data** fills the views
with clearly labelled sample rows for layout review; those rows are never saved.

## Extending it

`assets/app.js` holds the two extension points:

- `INCIDENT_TYPES` and `FORM_SCHEMA` — the three forms and their fields.
  `FORM_SCHEMA.theft` holds the agreed Theft schema (sections, fields, types,
  options, conditional rules); the other two stay `null` until agreed.
  Add a schema there and the form page renders it automatically.
- `CONFIG.db` — the data source. `mode: 'local'` today; `'supabase'` with the
  project URL and publishable key once the schema exists. The write path is
  intentionally closed in `Store.write`.

## Files

```
index.html            application shell and navigation
assets/app.css        design system, dashboard, report and print styles
assets/app.js         router, data layer, views, charts
supabase/schema.draft.sql   draft schema and access rules (not applied)
```
