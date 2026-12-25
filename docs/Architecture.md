---
tags: [nivaro, code]
---
# Architecture

```mermaid
flowchart LR
  B[React app in the browser] -->|public key, row rules apply| D[(Supabase database)]
  B -->|login token| A["/api functions on Vercel"]
  A -->|service-role key, row rules skipped| D
  B -->|sends and checks the SMS code| M[MSG91]
  A -->|confirms the code| M
  A -->|rate limits and used codes| R[Upstash Redis]
```

## The two ways to reach data

1. **Straight to Supabase** from `src/services/`. Bookings, jobs, services, commission and technician profiles work this way. The [[Database]] decides what each person may see or change.
2. **Through `/api`** with `bffFetch` in `src/lib/bffClient.ts`, which adds the login token. Login, account changes, support tickets, admin invites and technician approval work this way, because they need the service-role key.

The service-role key skips row rules, and database functions such as `is_admin()` do not see the caller. Every `/api` route must therefore check the person itself, with `requireUser` or `requireAdmin` from `api/_lib/supabaseAdmin.mjs`.

## Pages

There is no router library. `src/App.tsx` compares the address and picks the page. Use `navigateTo` in `src/lib/navigate.ts` to move between pages.

A new address may need up to three changes:

- `src/App.tsx`, to show the page.
- `vercel.json`, or a direct visit returns a 404.
- `src/lib/pageMeta.ts`, for a public page. The build writes one HTML file per page listed there, so link previews show the right title.

## Server routes

| Route | Job |
| --- | --- |
| `api/auth/msg91-verify.mjs` | SMS login and sign-up, and the check for whether a number has an account |
| `api/me.mjs` | Says whether the login is an admin, technician or customer |
| `api/account.mjs` | Profile, phone, email, password and account deletion |
| `api/admin/technicians.mjs` | Approve, block or remove a technician |
| `api/admin/invite-generate.mjs`, `api/admin/accept-invite.mjs` | Admin invite links |
| `api/support/` | Support tickets |
| `api/bookings.mjs`, `api/commissions.mjs` | Old routes that no screen calls. See below. |

> [!warning] Old booking and commission routes
> The app now uses the database functions in [[Roles-and-jobs]] instead. Do not build on the old routes. Completing a booking there calls `complete_booking_atomic`, and the commission settings route reads `commission_config`. Neither exists in the live database. The commission collect route sets a `status` column that `commission_ledger` does not have.

## Browser copies

`bookingService`, `customerService`, `technicianService` and `paymentService` keep copies in browser storage under names starting `lh_`. The database is the real record. `src/services/clearCachedData.ts` clears personal details at logout.

Without Supabase settings, the site opens but cannot save bookings. Demo mode works only on localhost, with `VITE_ENABLE_DEMO_MODE=true`.

## Settings

`.env.example` lists the names. Never write the values in a note.

## Tests and going live

- `npm run test:security` runs most files in `tests/`. Many tests read source files as text, so renaming or rewording code can fail one.
- GitHub checks run only for pull requests into `deploy/nivaro` and `main`. For any other branch, run the checks yourself.
- Merging does not update the live site. The live version is chosen in Vercel.
- Login is off on preview links, because the server keys are set for production only.
