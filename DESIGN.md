# DESIGN.md — Nivaro Design System

> **Status:** Active canonical design system for Nivaro. Preserves Nivaro's established brand identity, logo (`/brand/nivaro-logo.png`), and official 60-30-10 palette.

---

## 1. Brand Principles
1. **Local Trust First:** Every screen communicates clear, honest information for Chirala households and local electrical/plumbing professionals. Zero fake ratings, counts, or artificial urgency.
2. **Clarity Over Decoration:** Apple-inspired restraint (generous whitespace, clean 1px warm borders, scannable hierarchy) paired with Urban Company-level booking clarity.
3. **Price & Scope Transparency:** Always surface inspection/quote conditions and settlement terms (`Cash or UPI after completion`) before confirmation.

---

## 2. Colour Tokens (`tailwind.config.js` & `src/index.css`)

| Role | Token | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **60% Dominant Surface** | `cream` / `cream-100` / `cream-50` | `#F5E6CC` / `#FAF3E7` / `#FDFBF7` | Page backgrounds, soft section bands, secondary containers |
| **Surface Borders** | `cream-border` | `#E8D5B5` | 1px card dividers, input borders, section hairlines |
| **30% Text & Structure** | `charcoal` / `charcoal-heading` / `charcoal-muted` | `#4A4A4A` / `#2E2E2E` / `#6E6E6E` | Body copy, primary headings, secondary metadata, dark header/logo backing |
| **10% Primary Accent / CTA** | `terracotta` / `terracotta-hover` / `terracotta-light` | `#E27D60` / `#D26B4E` / `#FDF0EB` | Primary buttons (*Book a Service*, *Join as a Professional*), active tabs, focus accents |
| **Supporting Trust / Success** | `forest` / `forest-light` | `#2D4F1E` / `#EDF5EA` | Approved professional status, verified indicators, completed states, security assurances |

*Rule:* Do not introduce external brand palettes (`purple`, `neon`, `navy`/`gold` on new application surfaces).

---

## 3. Typography
- **Type Scale:** Clean system/sans stack with tight tracking (`tracking-tight`) on `h1`–`h3`.
  - Display `H1`: `text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.08] text-charcoal-heading`
  - Section `H2`: `text-3xl sm:text-4xl font-extrabold tracking-tight text-charcoal-heading`
  - Card `H3`: `text-lg sm:text-xl font-bold text-charcoal-heading`
  - Eyebrow: `text-xs font-bold uppercase tracking-[0.18em] text-terracotta-active`
  - Body: `text-sm sm:text-base leading-relaxed text-charcoal`
  - Tabular numbers (`tabular-nums`) for prices (`₹`), dates, booking IDs (`LH-`), and step counters (`01`, `02`, `03`).

---

## 4. Spacing & Layout Grid
- **Container:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`
- **Section Vertical Rhythm:** `py-16 md:py-20` with `1px` `border-cream-border` separators.
- **Card Padding:** `p-6 sm:p-8` (`rounded-2xl`), avoiding nested card-in-card clutter.

---

## 5. Component Rules (`src/components/ui/`)
- **Buttons (`Button.tsx`):** Minimum `min-h-[44px]` (`48px` for primary hero/form CTAs); `rounded-xl`; single primary `terracotta` action per section/card.
- **Cards (`Card.tsx`):** `rounded-2xl border border-cream-border` on `white`, `cream-50`, or `cream-100`.
- **Badges (`Badge.tsx`):** Pill (`rounded-full`) semantic status only (`forest` = Approved/Verified, `terracotta` = Action/Waitlist, `cream` = Neutral).
- **Forms & Inputs:** Visible `<label>`s, inline validation messages (`role="alert"`), `16px` mobile font size to prevent iOS Safari zoom.
- **Modals / Drawers:** Escape-key dismissal, focus trapping, accessible close buttons—**never** browser `alert()` or `prompt()`.

---

## 6. Interaction & Motion Principles
- **Purposeful Transitions Only:** `150–200ms` ease-out on hover/border/focus states; never block user input with artificial animations.
- **Reduced Motion:** Respect `@media (prefers-reduced-motion: reduce)` globally (`src/index.css`).
- **Tactile Feedback:** Clear `:hover`, `:active`, and `disabled` states on every interactive element.

---

## 7. Accessibility & Responsive Behaviour
- **Focus Ring:** High-contrast `#2E2E2E` 2px outline + `rgba(226, 125, 96, 0.35)` halo on all focusable elements (`focus-visible`).
- **Contrast:** Charcoal `#2E2E2E` / `#4A4A4A` on `#FDFBF7` / `#FAF3E7` and white text on `#2E2E2E` / `#2D4F1E` (ensure large/bold text on `#E27D60` or use `#BF5C41` `terracotta-active` for small text on light backgrounds).
- **Mobile-First (`390×844` baseline):** Zero horizontal overflow (`overflow-x-hidden`), single-column stacking, `44px+` touch targets, sticky bottom action bar on multi-step booking if needed.

---

## 8. Anti-Patterns (Strictly Forbidden)
- Generic AI purple/indigo gradients or neon glow effects.
- Card-inside-card-inside-card nesting.
- Fake star ratings, fake "10,000+ bookings", fake countdowns, or unverified ETA badges.
- Native `window.alert()` / `window.prompt()` in Admin or Customer portals.
- Querying protected RLS tables (`public.technicians`) from unauthenticated public pages.
