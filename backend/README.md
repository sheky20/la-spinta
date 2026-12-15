# La Spinta backend

Cloudflare Worker `laspinta-api` + D1 `laspinta-db` (separate from TYJA resources).
Live API: https://laspinta-api.sabibyshekinahavagah.workers.dev (`/api/health`, `/api/programmes`).

Privacy: screenshots never reach the server. On-phone OCR (Tesseract.js) extracts
candidate names in the browser; the API stores only recipient/post, quota/activity,
day (programme timezone, Africa/Lagos) and status.

Auth: PBKDF2-hashed passwords, bearer session tokens stored hashed in D1.
Seeded users: `shekinah` (owner), `maureen` (admin, Maureen's Job Hunt),
`bba-admin` (admin, BBA Push Group) — temporary passwords are NOT in this repo;
they live in Shekinah's private file and must be changed on first sign-in.
Students join only via an admin-generated invite link (`/?invite=...`, 14 days)
and choose their own username/password.

Redeploy: `npx wrangler deploy` (wrangler.toml has the D1 id), schema in
`schema.sql`. Tests: `node test.mjs`.
