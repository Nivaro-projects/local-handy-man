---
tags: [nivaro, code]
---
# Code map

## Screens

| Address | Start here | Then |
| --- | --- | --- |
| `/` | `src/App.tsx` | `src/components/Hero.tsx`, `src/components/Services.tsx`, `src/components/HowItWorks.tsx`, `src/components/TrustSupport.tsx` |
| `/services` | `src/pages/ServicesCatalogPage.tsx` | `src/services/serviceCatalog.ts` |
| `/book` | `src/pages/BookPage.tsx` | `src/components/BookingSection.tsx`, `src/lib/location.ts`, `src/lib/visitTime.ts` |
| `/login` | `src/components/LoginPage.tsx` | `src/components/auth/`, `src/services/authService.ts` |
| `/customer` | `src/components/CustomerDashboard.tsx` | `src/components/account/`, `src/components/BookingProgress.tsx` |
| `/technician` | `src/components/TechnicianPortal.tsx` | `src/components/technician/`, `src/services/jobService.ts` |
| `/admin`, `/reset-password` | `src/components/AdminDashboard.tsx` | `src/components/admin/` |
| `/accept-invite` | `src/pages/AcceptInvitePage.tsx` | `api/admin/accept-invite.mjs` |
| `/about`, `/contact`, `/pricing`, `/privacy`, `/terms`, `/refund`, `/cookies` | `src/pages/InfoPage.tsx` | `src/lib/pageMeta.ts` |

## Features

| Feature | File |
| --- | --- |
| List of services, shown everywhere | `src/services/serviceCatalog.ts` |
| Creating and reading bookings | `src/services/bookingService.ts` |
| Accepting, returning and finishing jobs | `src/services/jobService.ts` |
| Commission rates and records | `src/services/commissionService.ts`, `src/lib/jobRules.ts` |
| Changing a name, phone, email or password | `src/services/accountService.ts` |
| Sending and checking SMS codes | `src/services/msg91Service.ts` |
| Support tickets | `src/services/supportService.ts` |
| Business name, address and opening hours | `src/lib/seo.ts` |
| Colours, fonts and motion | `src/index.css` |

## Files many others depend on

Change these with care. The count is how many other app or server files import each one.

| File | Imported by |
| --- | --- |
| `src/types.ts` | 28 |
| `src/services/supabase.ts` | 19 |
| `api/_lib/supabaseAdmin.mjs` | 15 |
| `src/components/auth/AuthFields.tsx` | 12 |
| `src/services/authService.ts` | 9 |
| `src/services/customerService.ts` | 9 |
| `src/services/serviceCatalog.ts` | 9 |

`src/services/authService.ts` and `src/services/bookingService.ts` are each over 1,100 lines. Search inside them rather than reading them whole.

## Files no screen uses

- `src/components/AdminPanel.tsx`, `src/components/WhyUs.tsx`, `src/components/CommonProblems.tsx` and `src/components/CustomerAuthModal.tsx`. Tests still read the last two.
- `src/components/ui/index.ts` and the parts reached only through it: `Badge`, `Button`, `Card`, `EmptyState`, `Input`, `Modal` and `Toast`. The screens use `src/components/ui/Popup.tsx`, `src/components/auth/AuthFields.tsx` and `src/components/admin/parts.tsx`.

For what the screens do, see [[Roles-and-jobs]]. For how they reach data, see [[Architecture]].
