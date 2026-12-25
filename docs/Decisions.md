---
tags: [nivaro, decisions]
---
# Decisions

## Settled

| Decision | Where it shows |
| --- | --- |
| Start with electrical and plumbing, in Chirala only | `services` table |
| Booking needs an account | `src/pages/BookPage.tsx` |
| SMS login only for numbers that already have an account | [[Accounts-and-login]] |
| The customer pays the technician after the job, and nothing in advance | [[Roles-and-jobs]] |
| No Aadhaar numbers or photos are stored | `src/pages/InfoPage.tsx` |
| Supabase is the backend. Firebase is retired. | [[Architecture]] |
| No red, orange or terracotta. Blue only in two home banner slides. Green only for ticks and success. | `src/index.css` |
| The logo is never redrawn or recoloured | `public/brand/` |

## Working values the founder has not confirmed

The code needs a value, so it has one. Ask before treating any of these as policy.

| Question | Value now | Where |
| --- | --- | --- |
| What commission does Nivaro take? | 10% for every service | `commission_settings` table |
| How many unfinished jobs can a technician hold? | 3 | `claim_job` function |
| How far does Nivaro travel? | 10 km around Chirala | `src/lib/location.ts` |
| What are the visit hours? | 8 AM to 7:30 PM, in three slots | `src/lib/visitTime.ts` |

## Not decided

- Whether to charge a visit fee.
- Whether the customer gives the technician a code to start the job. This needs a database change.
- What to do with the unused files and routes listed in [[Code-map]] and [[Architecture]].

When one of these is settled, move it to the first table in the pull request that acts on it.
