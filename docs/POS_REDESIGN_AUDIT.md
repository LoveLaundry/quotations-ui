# POS Redesign — Audit Report

Date: 2026-11-30 · Scope: Laundry POS + Price List / Bills screens + design system

Read-only audit. No code changes were made during this pass.

## 1. What exists today

**Design system**
- Canonical tokens: `src/ll-design-tokens.css` (strict 5-colour system, spacing 4/8 scale, radius, elevation/shadows, Inter typography tokens, status tints), consumed via `src/ll-theme.tsx` (light/dark), plus CSS layers (`index.css`, `surface-polish.css`, `layout-polish.css`, `App.css`) and feature CSS (`pos.css`).
- UI kit: `src/components/ui/*` — button, card, badge, bill-status-badge, confirm-dialog, data-table, dialog, dropdown-menu, empty-state, error-state, filter-bar, input, notice, pagination, search, skeleton, stat-card, table, tabs, toolbar, etc.

**POS feature** (`src/features/pos/`)
- `pages/pos-page.tsx` (tabs: order / attention / collection; save/print/payment/collection orchestration), `lib/pos.ts` + `lib/pos.test.ts` (totals, statuses, meta, payloads), `types.ts`, `services/pos.service.ts`, `hooks/usePosData.ts`, components (order workspace, billing panel, collection panel, attention board, receipt, keypad).

**Billing / documents** (`src/features/quotations`, `src/features/shop-bills`)
- Bills list (status sections, quick view, card actions, unbilled gate-pass cards), bill detail, bill builder, shop bills list/detail, gate passes, deliveries, returns, customers, quotations.

**Backend** (`system-managment/bill-service`)
- FastAPI + MongoDB: `models.py` (Pydantic — several money fields typed as `float`), `routers/shop_bills.py`, `services/` (idempotency, balance engine, bill sync, …).

## 2. Critical UX / visual bugs found (redesign blockers)

1. **Per-text borders & boxes.** Bill cards hand-roll their shell:
   `rounded-xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-xs)]` — hard-coded `bg-white` (dark-theme unsafe) and it bypasses the design-system `Card` (which adds `glass-card scroll-reveal rounded-xl border bg-[var(--surface)] shadow-[var(--shadow-xs)]`). Inner rows use `border-t ... pt-2.5` with inline `style={{ borderColor: 'var(--border)' }}` → visible inner dividers. Unbilled cards repeat the pattern. Quick-view totals box repeats a bordered box. Fix: one card border + soft shadow + 16px padding + 12px radius, no inner borders, spacing-only separation.

2. **Weak card hierarchy.** Title/subtitle compete; status + item-count stacked in a top-right cluster; amount rendered at `text-[14px] font-bold` instead of a large display value; meta line (`N items · date`) missing; owed/paid at `text-[11px]` mixed with a verification dot.

3. **Draft shows “Owed …” in red with a green tick.** `bills-list-page.tsx` computes `owed` for every bill (even `DRAFT`) and renders it red when > 0; a green `VerificationStatus` sits beside it. Status, payment state and amount are not separated, and Draft must never show “Owed”. Draft must show “Not yet issued”.

4. **Dead “No linked gate pass”.** Rendered as plain `<span>` in the bill card footer — no action. Must become an actionable **Link gate pass** control.

5. **Tiny unlabeled actions.** `EntityCardActions` uses `h-7 w-7` (28px) icon buttons with `title` only; no visible labels; Delete sits adjacent to Edit (page-level `ConfirmDialog` exists, good) and overflow menu (View/Edit/Duplicate/Print/Share/Delete) is not implemented.

6. **Clipped horizontal card strip.** Status sections currently use `grid gap-3 ... sm:grid-cols-2 xl:grid-cols-3` — responsive, but no Card/Table view toggle, no saved preference, and unbounded card content can still squeeze. Requirement: responsive grid or table/list toggle, remember choice.

7. **Money formatting inconsistencies.** `formatRs` → `Rs. 3,500` (no thousand-sep issue, but **0 decimals**, `Rs.` prefix); bill cards → `LKR {x.toFixed(2)}`; QuickView → `LKR {x.toFixed(2)}`; dashboards → various. Requirement: single formatter, e.g. `LKR 5,255.00` (grouped, 2 decimals).

## 3. Logic & data risks

- **Float money.** Frontend totals use JS numbers (`computeTotals`, discounts, change); backend Pydantic money fields are typed `float`. No shared rounding rule; no integer-paisa/decimal layer. Violation of the money invariant.
- **Single source of truth.** `computeTotals` in `pos/lib/pos.ts` is the client source; server recomputes via balance engine — good — but `deriveStatuses` compares floats, `Math.max(0, …)` clamps, no cent rounding.
- **Status state machine.** POS meta derives processing/collection/payment; bill status mapping (`billStatusFor`) is simplistic (COMPLETED → READY_FOR_DELIVERY; full collection → DELIVERED). Backend enum coverage should be verified.
- **POS gaps (feature audit):** quick-cash buttons missing (1000/2000/5000); split payments / credit & owed / partial payment flows thin (partial = amountPaid only); hold/resume carts missing; keyboard shortcuts incomplete (only Ctrl+S, F2→focus, Alt+1..3; missing F4 pay / F8 hold / Esc cancel / help overlay); offline queue + idempotency wiring partially in place.
- **Backend:** idempotency service exists (`services/idempotency.py`) — needs confirmation it is wired into shop-bill create/payment endpoints; atomic sale+stock+payment+gate-pass transaction coverage not confirmed; optimistic locking via `bump_version` exists.

## 4. Design-system gaps

- `--radius-xl: 18px` in tokens vs Tailwind `rounded-xl` = 12px used by `Card` → split definition source.
- Hard-coded visual values in feature screens (`text-[13px]`, `text-[11px]`, `rounded-lg`, `bg-white`, `focus:ring-[var(--danger)]/10`) instead of token utilities.
- Tabular numerals not enforced for money columns.
- Cancelled should be muted + strikethrough; Confirmed (blue) and Overdue (red) statuses missing from badge.

## 5. Severity summary

| # | Problem | Severity | Phase |
|---|---------|----------|-------|
| 1 | Per-text borders/dividers + hard-coded bg | High (user complaint) | 1 |
| 2 | Draft “Owed” red + green tick | High (user complaint) | 1 |
| 3 | Weak hierarchy / amount not prominent | High | 1 |
| 4 | Dead “No linked gate pass” | High | 2 |
| 5 | Tiny unlabeled actions | Medium | 2 |
| 6 | No Card/Table toggle, no view pref | Medium | 3 |
| 7 | Money format inconsistency | High | 4 |
| 8 | Float money / no rounding/single-source hardening | High (logic) | 5+ |
| 9 | POS quick-cash / shortcuts / hold / split / offline | High (feature) | 6+ |

---

# POS Redesign — Implementation Plan

Phases (small, reviewable steps; each ends green on tsc/build/tests):

- **Phase 1 (design + bill cards):** Card consistency, hierarchy, Draft/payment semantics, amount formatting in list cards.
- **Phase 2 (actions):** EntityCardActions touch targets + labels + overflow; gate-pass link action; delete confirm (undo decision pending).
- **Phase 3 (list UX):** Card/Table view toggle + persisted preference; filters/sort (partial scope).
- **Phase 4 (POS quick wins):** canonical `formatRs` (`LKR 5,255.00`), quick-cash buttons, change due, shortcuts F2/F4/F8/Esc + help overlay.
- **Phase 5 (money layer):** shared money module (integer paisa or decimal) + rounding rule + tests; migrate `computeTotals` consumers.
- **Phase 6 (backend):** Decimal money, idempotency verification, atomicity, status machine.
- **Phase 7 (deliverables):** migration notes, manual QA checklist.

Decisions made (no ambiguity left): `/pos` stays `fullScreen` ADMIN/MANAGER-only; processing COMPLETED → READY_FOR_DELIVERY; full collection → DELIVERED; draft persistence key `ll-pos-draft-v1`; server bill numbers; client locks + optional `X-Idempotency-Key`.

Next: begin Phase 1.
