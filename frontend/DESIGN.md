# DESIGN.md — Nivaro Apple-Inspired Design System

> **Status:** Active canonical design system for Nivaro (Chirala Electrical & Plumbing Marketplace).  
> **Theme Support:** Light, System, and Dark modes via `ThemeProvider` (`src/context/ThemeContext.tsx`) and CSS custom properties (`src/index.css`).  
> **Retired Palettes:** Do **not** restore legacy terracotta (`#E27D60`), cream (`#F5E6CC`), charcoal (`#4A4A4A`), forest-green (`#2D4F1E`), or navy/gold tokens.

---

## 1. Brand Principles
1. **Clarity Over Decoration:** Content-first visual hierarchy, purposeful whitespace, and hairline borders (`1px`).
2. **Consistency Across All Surfaces:** Customer website, booking flow, Customer Dashboard, Professional Portal, and Admin Dashboard share the same semantic tokens and UI primitives (`src/components/ui/`).
3. **Truthful Interactions:** Loading, success, and error states reflect actual backend responses (Supabase/BFF). No fake metrics, ratings, or optimistic success masks.
4. **Accessibility & Performance First:** Target WCAG 2.2 AA contrast, keyboard navigation, `prefers-reduced-motion`, and fast initial paint.

---

## 2. Approved Color Tokens (`src/index.css` & `tailwind.config.js`)

| Semantic Token | CSS Variable | Light (`:root`) | Dark (`html.dark`) | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `canvas` | `--color-canvas` | `#F5F5F7` | `#000000` | Page & viewport background |
| `surface` | `--color-surface` | `#FFFFFF` | `#0A0A0A` | Primary cards, modals, navigation bars |
| `surface-elevated` | `--color-surface-elevated` | `#FFFFFF` | `#1C1C1E` | Elevated cards, popovers, dropdowns |
| `surface-subtle` | `--color-surface-subtle` | `#F2F2F4` | `#111114` | Nested panels, table headers, input wells |
| `ink` | `--color-ink` | `#1D1D1F` | `#FFFFFF` | Primary headings, labels, body copy |
| `ink-secondary` | `--color-ink-secondary` | `#6E6E73` | `#AEAEB2` | Supporting copy, metadata, captions (WCAG AA ≥ 4.6:1 on canvas/surface) |
| `ink-muted` | `--color-ink-muted` | `#86868B` | `#8E8E93` | Large display subtitles & non-critical decorative text only |
| `cta` | `--color-cta` | `#0071E3` | `#0A84FF` | Primary actions, active selections, focus accent |
| `cta-hover` | `--color-cta-hover` | `#0077ED` | `#2396FF` | Primary button hover |
| `cta-active` | `--color-cta-active` | `#0068D1` | `#006EE8` | Primary button pressed state |
| `link` | `--color-link` | `#0066CC` | `#409CFF` | Inline links and text actions |
| `hairline` | `--color-hairline` | `#D2D2D7` | `#3A3A3C` | 1px card borders, dividers, input outlines |
| `status-success` | `--color-green` / `--color-green-text` | `#34C759` / `#1F7A36` | `#30D158` / `#30D94A` | Verified/Approved states, completed jobs |
| `status-warning` | `--color-orange` / `--color-orange-text` | `#FF9500` / `#A64B00` | `#FF9F0A` / `#FFB340` | Pending approval, caution banners |
| `status-error` | `--color-red` / `--color-red-text` | `#FF3B30` / `#C81E1E` | `#FF453A` / `#FF6961` | Validation errors, destructive actions, rejected states |

---

## 3. Typography Scale
- **Font Stack:** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif`
- **Scale & Tokens:**
  - **Display:** `text-4xl sm:text-5xl lg:text-[64px] font-semibold tracking-[-0.035em] leading-[1.05]`
  - **H1:** `text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[-0.03em] leading-[1.1]`
  - **H2:** `text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-[1.15]`
  - **H3:** `text-lg sm:text-xl font-semibold tracking-[-0.02em] leading-[1.25]`
  - **H4–H6:** `text-base font-semibold tracking-[-0.015em]`
  - **Body Large:** `text-base sm:text-lg leading-relaxed`
  - **Body Regular:** `text-sm sm:text-base leading-relaxed`
  - **Body Small / Label:** `text-xs sm:text-sm font-medium`
  - **Caption / Eyebrow:** `text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary`
  - **Numeric Alignment:** Use `tabular-nums` for prices (`₹`), dates, booking IDs (`LH-`), and counters.

---

## 4. Spacing Scale & Responsive Grid
- **Base Scale:** `4px` unit (`p-1` = 4px, `p-2` = 8px, `p-3` = 12px, `p-4` = 16px, `p-6` = 24px, `p-8` = 32px, `py-16 md:py-20` section rhythm).
- **Container & Gutters:** `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`.
- **Grid:** 12-column responsive grid (`grid-cols-1 md:grid-cols-2 lg:grid-cols-12`, `gap-6 lg:gap-8`).
- **Breakpoints:** Mobile `< 640px` (`390px` baseline), Tablet `640px–1023px`, Laptop `1024px–1279px`, Desktop `>= 1280px`.

---

## 5. Component Specifications (`src/components/ui/`)
- **Buttons (`Button.tsx`):** `rounded-xl`, `min-h-[44px]` (`48px` hero/checkout CTAs), variants: `primary` (`bg-cta text-white`), `secondary` (`bg-ink text-surface`), `outline` (`bg-surface border-hairline text-ink`), `ghost`, `danger`. Includes `isLoading` spinner state.
- **Cards (`Card.tsx`):** `rounded-2xl border border-hairline bg-surface` (or `surface-subtle` / `surface-elevated`), `p-6 sm:p-8`.
- **Badges (`Badge.tsx`):** `rounded-full` pills pairing icon/label with accessible contrast (`neutral`, `info`, `success`, `warning`, `error`). Never rely on color alone.
- **Inputs (`Input.tsx`):** Explicit `<label>`, `min-h-[44px]`, `text-base sm:text-sm` (prevents iOS Safari zoom), `border-hairline`, inline `role="alert"` error message.
- **Modals (`Modal.tsx`):** `role="dialog"`, `aria-modal="true"`, Escape-key dismissal, backdrop click, explicit close button. Replaces all browser `alert()` / `prompt()` / `confirm()` calls.
- **Toasts (`Toast.tsx`):** Non-blocking status notifications (`role="status"` / `role="alert"`).
- **Empty States (`EmptyState.tsx`):** Icon, concise title, explanation, and recovery CTA.

---

## 6. Interaction & Motion Principles
- **Motion Tokens (`src/index.css`):**
  - `--duration-fast: 150ms` (buttons, inputs, links)
  - `--duration-normal: 200ms` (cards, theme transitions)
  - `--duration-slow: 300ms` (modals, drawers)
  - `--ease-standard: cubic-bezier(0.22, 1, 0.36, 1)`
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` disables non-essential transitions/animations globally.

---

## 7. Accessibility Requirements (WCAG 2.2 AA)
- **Focus Ring:** Dual-contrast `focus-visible` indicator (`2px` `--color-surface` inner gap + `3px` `--color-cta` outer ring) visible on all surfaces including `#0071E3` buttons.
- **Touch Targets:** Minimum `44×44px` on all interactive buttons, links, and form controls.
- **Semantics:** Landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`), native `<details>` FAQs, `aria-live="polite"` for status updates.

---

## 8. Anti-Patterns (Forbidden)
- Scattering raw hex colors (`#1D1D1F`, `#F5F5F7`, `#0071E3`, `#E0CEAF`) where semantic Tailwind tokens apply.
- Restoring retired palettes (terracotta, cream, charcoal, forest-green, navy, gold).
- Using `window.alert()`, `window.prompt()`, or `window.confirm()` in user/admin flows.
- Fabricated testimonials, fake booking counts, or decorative continuous animations.
- Using `#86868B` or bright `#34C759`/`#FF9500` for small body text on white backgrounds (contrast failure).

---

## 9. Implementation Example

```tsx
import { Button, Card, Badge } from '@/components/ui';

export function ServiceSummaryCard() {
  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-ink">Electrical Inspection</h3>
        <Badge variant="success">Approved Network</Badge>
      </div>
      <p className="text-sm text-ink-secondary">
        On-site assessment and clear quote before repair begins.
      </p>
      <Button variant="primary" size="md">Book a Service</Button>
    </Card>
  );
}
```
