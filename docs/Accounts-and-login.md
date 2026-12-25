---
tags: [nivaro, security]
---
# Accounts and login

| Person | Logs in with | Record |
| --- | --- | --- |
| Customer | A code sent by SMS | `customers`, where `id` is the login's id |
| Technician | A code sent by SMS, or a phone number or email with a password | `technicians`, linked by `auth_user_id` |
| Admin | Email and password | `admin_users`, linked by `auth_user_id` |

## Customer login by SMS

1. `/api/auth/phone-status` says whether the number has a customer account. Login works only for numbers that do. New people sign up first.
2. The browser sends the code and checks it with MSG91, through `src/services/msg91Service.ts`. MSG91 returns a token.
3. `api/auth/msg91-verify.mjs` confirms the token with MSG91, refuses a used one, and returns a Supabase login. Sign-up also creates the `customers` row there.

Rate limits and used tokens live in Upstash Redis. If Redis is missing or down in production, login stops rather than running without limits.

> [!note] Internal email addresses
> Supabase needs an email address to create the login, so SMS accounts get one ending in `@phone.nivaro.internal`. It is not a mailbox. Never show it or send mail to it.

## Changing an account

`src/components/account/AccountSettings.tsx` is shared by all three kinds of account. It calls `api/account.mjs`, which asks for an SMS code before it changes a phone number. An admin's phone is only a contact detail and never becomes a login.

Deleting a customer account removes personal details but keeps job and money records. It is refused while a technician is on a job.

## Admin access

`api/me.mjs` looks for an active row in `admin_users`. Nothing else makes a person an admin.

An admin creates an invite link that works once and lasts 48 hours. Only a fingerprint of the link is stored in the database.

## Technician approval

New technicians start as `Pending Approval` and see no jobs until an admin approves them. The site does not store Aadhaar numbers or photos. See [[Decisions]].

The access rules behind all of this are in [[Database]].
