---
tags: [nivaro, product]
---
# Roles and jobs

## Who does what

| Person | Can do |
| --- | --- |
| Visitor | Look at services and public pages. Booking needs an account. |
| Customer | Book, follow their bookings, cancel before a technician is on the job, rate a finished job, open a support ticket, change or delete their account |
| Technician | Register and wait for approval, go on or off duty, accept open jobs in their own trade, start, return or finish a job, see their earnings |
| Admin | See all bookings, approve, block or remove technicians, add services or switch them off, set commission, mark commission as collected, answer tickets, invite another admin |

One login can be both a customer and a technician. [[Accounts-and-login]] explains how each person gets in, and [[Database]] lists the rules that enforce this table.

## A job from start to finish

```mermaid
stateDiagram-v2
  [*] --> New: customer books
  New --> Accepted: technician accepts
  Contacted --> Accepted: technician accepts
  Assigned --> Accepted: technician agrees
  Accepted --> InProgress: work starts
  Accepted --> Contacted: cannot attend
  Assigned --> Contacted: cannot attend
  InProgress --> Completed: bill entered
  New --> Cancelled
  Contacted --> Cancelled
```

The diagram shows what customers and technicians can do. The saved name for `InProgress` is `In Progress`. `Assigned` is left from when an admin gave jobs out. The admin page can still change a job's status by hand.

| Step | Database function | Rule |
| --- | --- | --- |
| See open jobs | `open_jobs` | On-duty, approved technicians see jobs in their own trade, without the customer's name, phone or street address |
| Accept | `claim_job` | The first to accept gets the job. A technician can hold 3 unfinished jobs. |
| Cannot attend | `release_job` | The job goes back for others, and the reason is saved |
| Finish | `complete_job` | Saves the bill, the payment and the commission together |

`src/services/jobService.ts` calls all four. The technician page checks for new jobs while it is open. There are no push notifications.

## Money

The customer pays the technician directly, by cash or UPI. The site takes no payment. When a job is finished, the database works out the commission from `commission_settings` and saves it in `commissions` as `Due`. An admin marks it `Collected`.

`commissionFor` in `src/lib/jobRules.ts` shows the same sum on screen. If the rule changes, change it there and in the `record_commission` function.
