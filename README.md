# Security management all in one

A web application for security incident management: incident reporting, live
statistics, and formal report output.

**Status: shell, v0.1.0.** The frame is complete. The three incident forms are
deliberately empty: their fields come from the client's incident template,
which is analysed and agreed before any field is built.

## Sections

| Section | What it does |
| --- | --- |
| Home | Every section as a button. |
| Security incident report | The three incident forms: Theft Incident, Sabotage incident, Fire incident. |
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
  `FORM_SCHEMA` stays `null` until the template is analysed.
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
