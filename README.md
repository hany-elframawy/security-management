# Security management all in one

A web application for security incident management: incident reporting, live
statistics, and formal report output.

**Status: shell, v0.3.0.** The frame is complete and the Theft Incident form is
built with the field list the client approved (37 fields across 10 sections,
including the incident narrative, the repeatable people block and the items
table with its running total). Sabotage incident and Fire incident stay as
placeholders until their fields are agreed. Saving is disabled on every form:
the database exists and enforces access by role, but the app does not write to
it until the client approves saving and a sign-in screen is added.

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

The database is live: Supabase project **security-management**, region
**eu-central-1 (Frankfurt)**, project URL
`https://ddgmoogyaktqewgkdptt.supabase.co`. It is a separate project from the
book site, with its own keys and its own data.

Tables: `incidents`, `incident_people`, `incident_items`,
`incident_attachments`, `incident_activity`, `profiles`, plus the
`incident_totals` view and a private storage bucket `incident-attachments`.
The type-specific field list lives in `incidents.data` (jsonb), so an agreed
template does not need a migration per field.

Access rules, all enforced in the database:

- Row level security is on for every table.
- Anonymous has no table grants and no policies: no read, no write, not even
  on the totals view.
- Only a signed-in user whose profile role is `admin`, `manager` or
  `investigator` can read incident data. A `viewer` sees none of it.
- Staff create their own incidents; the author or a manager can update one;
  only an admin can delete one.
- People, items and attachments follow their incident. The activity trail is
  append-only.
- Only an admin can change a role, and no user can promote themselves.
- The very first account created becomes `admin` so the app can be set up;
  every later account starts as `viewer`.

Saving in the app is still closed: `Store.write` throws until
`CONFIG.db.writesEnabled` is turned on, which waits on the client's approval of
the remaining field lists and on a sign-in screen. Nothing typed in a form is
stored anywhere today.

The dashboard and reports compute real figures from the active data source, so
they read zero while no records exist. **Show sample data** fills the views
with clearly labelled sample rows for layout review; those rows are never saved.

## Extending it

`assets/app.js` holds the two extension points:

- `INCIDENT_TYPES` and `FORM_SCHEMA` — the three forms and their fields.
  `FORM_SCHEMA.theft` holds the agreed Theft schema (sections, fields, types,
  options, conditional rules); the other two stay `null` until agreed.
  Add a schema there and the form page renders it automatically.
- `CONFIG.db` — the data source. The project URL and publishable key are in
  place; `mode` stays `'local'` and `writesEnabled` stays `false` until saving
  is approved. `Store.remote()` is the read path against the project.
- `THEFT_SCHEMA` fields accept `type: 'textarea'` with `rows`, `tall`,
  `max` and `counter` for long free text; `counter: true` adds the live
  character count under the box.

## Files

```
index.html            application shell and navigation
assets/app.css        design system, dashboard, report and print styles
assets/app.js         router, data layer, views, charts
supabase/schema.sql   applied schema: tables, RLS policies, storage bucket
```
