# Nivaro: guide for Claude

@AGENTS.md

Nivaro lets people in Chirala, India book a local electrician or plumber. One React app serves customers, technicians and admins. Supabase holds the data. Vercel hosts the site and the `/api` functions.

Read [docs/Home.md](docs/Home.md) first and open only the note your task needs. `[[Database]]` in a note means `docs/Database.md`.

## Rules that are easy to break

- Commands: `npm run dev`, `npx tsc --noEmit`, `npm run build`, `npm run test:security`. One test: `node tests/<name>.test.mjs`.
- The `.sql` files are not a full picture of the live database. Read "Files that mislead" in [docs/Database.md](docs/Database.md) before you change SQL.
- This repository is public. Never commit keys, customer details or unfixed security problems.
- The service-role key stays in `api/`. Anything named `VITE_` is sent to every visitor.
- Admin access comes only from the `admin_users` table, never from an email address or token metadata.
- Colours come from `src/index.css`. The colour lists in `README.md` and `DESIGN.md` are out of date.
- Text must be true. No invented ratings, customer counts, prices or guarantees.
- Skip `.agents/`, `agent/`, `scripts/`, `firestore.rules` and `*.before-opencode` when searching. The app uses none of them.
- Putting a version live, or changing the live database, needs the founder's go-ahead.

When a change makes a note wrong, fix the note in the same pull request, then run `node tests/docs-links.test.mjs`.
