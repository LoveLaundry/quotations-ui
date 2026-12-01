# POS Redesign — Implementation Plan

Source of truth for the redesign/upgrade programme. Derived from
`docs/POS_REDESIGN_AUDIT.md`.

## Phase 1 — Design system + bill/price-list cards

Status: **DONE** (commit `2fa38cd`). Card consistency, hierarchy, Draft/payment
semantics, amount formatting in list cards.

Goal: fix the exact visual complaints from the user screenshot with token-correct
markup, then move on.

1. **Card primitive** — keep `Card` (one border, soft shadow, radius, 16px padding) but
   remove ambiguity: `--radius-xl` token (18px) vs Tailwind `rounded-xl` (12px) — pick one
   source and align (`--radius-lg: 14px`? or set `--radius-xl: 12px`? → decision: keep
   Tailwind scale for components, set token alias `--radius-xl: 0.75rem` so they agree).
2. **Bill card markup** (`features/quotations/pages/bills-list-page.tsx`):
   - Replace hand-rolled shell with design-token card classes (border, `bg-[var(--surface)]`,
     `shadow-[var(--shadow-xs)]`, `rounded-xl`, padding via `CardContent`).
   - Remove inner `border-t` dividers / inline style borders → spacing + `space-y` only.
   - Hierarchy: icon + title (+ type label) | status badge right; large amount
     (`LKR 5,255.00`); meta line `65 items · Oct 31, 2026, 6:53 AM`.
   - Payment row only when not Draft: Paid / Balance + progress bar; Draft → “Not yet issued”.
3. **Draft / payment semantics** — Draft never shows “Owed”; red owed only for outstanding
   (non-DRAFT, non-cancelled) balances; green tick only on verified PAID context; label states
   explicitly: Draft (grey) / Confirmed (blue) / Paid (green) / Partially paid (amber) /
   Overdue (red) / Cancelled (muted).
4. **Money formatting** — single source: `formatRs` → `LKR 5,255.00` (Intl, currency LKR,
   min/max 2 fraction digits, grouped). Update `pos.test.ts`.

## Phase 2 — Actions & dead controls

Status: **DONE** (commit `2fa38cd`). EntityCardActions touch targets + labels;
gate-pass link action with bill deep-link prefill.

1. `EntityCardActions`: ≥44px touch targets, visible label (icon + sr-only/text), stopPropagation,
   danger styling for delete.
2. “No linked gate pass” → actionable **Link gate pass** button (navigate to gate-pass creation
   pre-filled with the bill).
3. Delete: keep permanent confirm dialog (server has no soft-delete); add Undo only where truly
   reversible (POS clears / drafts).

## Phase 3 — List UX

Status: **DONE** (commit `11010f2`). Card/Table view toggle persisted
(`ll-bills-view`); responsive table with mobile card fallback via shared
DataTable.

1. Card / Table view toggle for bills, preference persisted (localStorage).
2. Filters (status, date range, customer, owed/paid), sort, bulk select — incremental scope.

## Phase 4 — POS quick wins

Status: **DONE** (commit `5e68608`). Canonical `formatRs` (`LKR 5,255.00`)
+ quick-cash buttons (1000/2000/5000) shipped; cash change due + pay-in-full already
in billing panel. Shortcuts done: F2 → product grid, F4 → payment amount, Esc → clear
entry, Ctrl/Cmd+S → save, F8 → hold; help overlay added. Receipt/bill print upgrade,
F8 hold/resume and POS fast-entry search shipped.

1. Canonical money format + quick-cash buttons (1000/2000/5000) + change due.
2. Shortcuts: F2 search, F4 pay, F8 hold, Esc cancel, help overlay.
3. **Receipt/bill print upgrade — DONE this batch.** Centered branded receipt with
   logo (`/icon.png`), Bill No + Unique Code, payment rows, footer (www.lovelaundry.lk,
   created by Rasindu Dulshan Siriwardhana); print size chooser (60/80/100/120 mm, A4,
   A3, A5) with per-size receipt width + `@page` size; multiple same-item lines already
   supported via additive order lines.
4. **F8 hold/resume — DONE this batch.** Held carts persist via
   `ll-pos-held-carts-v1`; F8 holds the current order (clears to new draft); header
   "Hold cart" opens a resume/discard dialog; resume restores the parked draft.
5. **POS fast-entry search — DONE this batch.** Instant item search (Search/X icon,
   clear) + derived category chips (All + categories) filter the product grid via
   `visibleItems`; no-match state shows a contextual message. Barcode scan remains a
   follow-up (camera/USB peripheral integration).

## Phase 5 — Money + calculation layer

Status: **IN PROGRESS**. Shared money module `roundMoney` / `toPaisa` /
`fromPaisa` + `money.test.ts` shipped; POS calculations round through the
single rule; canonical formatter done. Remaining: migrate persistence/store to
integer paisa end-to-end and server-side single source of truth.

1. Shared money module (integer paisa or Decimal), one rounding rule, single totals source used by
   UI + API + reports; server recomputes and validates.

## Phase 6 — Backend hardening

Status: **IN PROGRESS** (backend repo `system-managment/bill-service` not yet changed).

1. Decimal money fields, idempotency confirmation, atomic transactions, status machine.

## Phase 7 — Deliverables

Status: **IN PROGRESS → migration notes DONE this batch** (`docs/POS_REDESIGN_MIGRATION.md`).

1. Migration notes — `docs/POS_REDESIGN_MIGRATION.md` (DONE).
2. Manual QA checklist — expanded in this file (DONE this batch).
3. Regression test plan — added in this file (DONE this batch).

## Manual QA checklist (initial → final)

- [ ] Bills list: card has one border + one soft shadow, no inner dividers, 16px padding, 12px radius.
- [ ] Draft bill: shows “Not yet issued”, no red owed, no green tick.
- [ ] Partial bill: amber partial + balance; Paid: green; Overdue: red.
- [ ] Amount shows `LKR 5,255.00` with thousand separators and 2 decimals.
- [ ] “No linked gate pass” opens link-gate-pass flow.
- [ ] Actions ≥44px, labeled, delete confirm.
- [ ] Card/Table toggle works and persists.
- [ ] POS: quick cash, change due, format, shortcuts.

### POS receipt / print

- [ ] Receipt shows centred logo, LOVE LAUNDRY head, Bill No, Unique Code, meta, items, totals, payment, footer.
- [ ] Receipt footer includes `www.lovelaundry.lk` and “Software created by Rasindu Dulshan Siriwardhana”.
- [ ] Print size chooser emits `@page { size }` + receipt width per selection (60/80/100/120 mm, A4, A3, A5).
- [ ] F2/F4/Esc/Ctrl+S/F8 shortcuts + help overlay behave as documented.

### POS hold/resume + search

- [ ] F8 holds current order; held carts persist; resume restores; discard/clear-all works.
- [ ] Search filters catalogue grid instantly; clear button resets; category chips filter; no-match state shows message.

## Regression test plan

- Money module: rounding without float artefacts, paisa conversions, `formatRs` canonical output.
- POS totals: discounts before extra charges, change due, format.
- Keypad: append/double-zero, single decimal, integer-only fields.
- Status dimensions: completion vs collection vs payment separation, partials, IN_PROGRESS.
- Notes: round-trip, ordinary notes, malformed/non-string tolerance, persisted bill payload.
- Attention buckets: urgent/overdue/ready/collected.
- Validation: customer/item/date requirements, ASAP bypass.

## Open items

- Barcode scan (camera + USB) integration for POS fast entry.
- Backend hardening (Decimal, idempotency, atomicity, status machine, item-level completion/collection).
- Migration of persisted drafts from float money to integer paisa.
