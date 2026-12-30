# Moving this app to a private repository and host

The app is plain static files: `index.html`, `config.js`, `assets/app.css`,
`assets/app.js`. Nothing is built, so a move is a copy plus one config change.

## What to change when it moves

1. **Repository and host.** Push the same files to the private repository, and
   point the host at the repository root. No path in the app depends on
   GitHub: routes are hash routes on one page.
2. **`config.js`, and only `config.js`.** It holds the app name, version, the
   Supabase project URL and publishable key, and the demo accounts. Change
   nothing in `app.js`.
3. **Demo accounts.** Delete `demoAccounts` from `config.js` once real accounts
   exist, so the review logins stop working.
4. **`robots.txt` and `sitemap.xml`.** Keep `Disallow: /`. If the host sits
   behind a password or an access proxy, the crawler rules stay as they are.
5. **Base URL in `sitemap.xml`.** Replace the `hany-elframawy.github.io`
   entries with the new address.
6. **`<meta name="robots" content="noindex...">`** stays in `index.html`.

## Secrets

No secrets are committed. The Supabase publishable key is public by design; the
database refuses anonymous traffic and enforces access by role. The database
password lives in the password vault, not in this repository. The service key
that creates accounts must never enter this repository: it belongs in a server
function's environment.
