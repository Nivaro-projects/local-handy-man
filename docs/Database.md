---
tags: [nivaro, database, security]
---
# Database

Supabase Postgres. This was read from the live database on 25 December 2026. Every table has row-level security, which means Postgres checks each row against the rules below.

## Tables

| Table | Holds | Who can read | Who can change |
| --- | --- | --- | --- |
| `services` | Trades people can book | Everyone, for active ones. Admins see all. | Admins |
| `customers` | Customer profiles | The customer, admins | The customer, admins. Rows are created by the server. |
| `technicians` | Technician profiles and approval status | The technician, admins, and a customer whose booking they are on | The technician, with limits, and admins |
| `admin_users` | Who is an admin | That admin | Server only |
| `admin_invites` | Fingerprints of invite links | Server only | Server only |
| `bookings` | Each request and its status | Its customer, its technician, admins | The same people, with limits |
| `booking_events` | History of status changes | The same people | Added by the database and server, never edited |
| `payments` | What the customer paid | Its customer, admins | `complete_job`, admins |
| `commission_settings` | One rate for all services, and optional rates for single services | Technicians, admins | Admins |
| `commissions` | Commission for each finished job | Its technician, admins | The database adds rows. Admins mark them collected. |
| `support_tickets` | Problems reported about a booking | Its customer, admins | The customer opens one. Admins update it. |
| `support_messages` | Messages on a ticket | Its customer, admins | Added, never edited |
| `audit_log` | Important actions | Admins | Database and server only |

No screen uses `invoices`, `commission_ledger` or the `technician_public_profiles` view. For money, use `payments` and `commissions`.

## Links that matter

- `customers.id` is the login's id. `technicians.id` is not. A technician's login is `technicians.auth_user_id`.
- `bookings.customer_id` points at the login. `bookings.assigned_technician_id` points at `technicians.id`.
- `bookings.service_category`, `technicians.service_category` and `commission_settings.service_name` hold the service's **name**, so renaming a service is not a simple edit.
- `bookings.version` goes up on every change. The screens do not check it when they save, so the last save wins unless a trigger refuses it.

## Rules beyond row access

Row rules decide which rows a person can touch. Triggers decide which changes are allowed:

- `check_booking_update` holds the status rules in [[Roles-and-jobs]] and stops people editing fields that are not theirs.
- `check_technician_update` guards technicians' own edits, including approval.
- `protect_customer_phone`, `protect_customer_email` and `protect_technician_contact` stop contact details changing without a check.
- `record_commission` saves the commission when a job is finished.

`is_admin()` reads only `admin_users`. `current_technician_id()` finds the approved technician who is logged in.

The service-role key used in `api/` skips row rules, and these triggers let it through. See [[Architecture]].

## Files that mislead

> [!warning] The SQL files are not a copy of the live database
> - `supabase/migrations/20261219_phase1_booking_financial_rpc.sql` is **not** applied. Do not run it as written.
> - `supabase/migrations/20261225_account_dispatch_services_commission.sql` **is** applied. Do not run it again.
> - Some security changes were made straight in the live database and have no file here.
> - `supabase/schema.sql` is older than all of this.
>
> Read the live structure before writing SQL.

## Changing the database

1. Write a new file in `supabase/migrations/` and an undo file in `supabase/rollback/`.
2. Add checks in `supabase/verification/`. `account_dispatch_checks.sql` shows the pattern: act as each kind of user, then roll back.
3. Get the founder's go-ahead before running it on the live database.
4. Update this note.
