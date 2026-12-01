# LoveLaundry POS Redesign — Migration Notes

Applies to the nested `system-manegment/quotations-ui` application (POS redesign
programme; commits `02fc224 → f1f7c6e`).

## 1. Behavioural / breaking changes shipped in this programme

### 1.1 Money formatting

- Canonical formatter: `formatRs` in `src/features/pos/lib/money.ts`
  (`LKR 5,255.00` — thousand separators, two decimals, no float artefacts).
- All POS, bill and receipt amounts must render through this module (or the shared
  `formatCurrency` in `src/lib/utils.ts` for quotations).
- Any legacy `toFixed(2)` / `toLocaleString` money rendering in POS surfaces must be
  migrated to `formatRs`.

### 1.2 Single rounding rule

- All money arithmetic rounds through `roundMoney` (Decimal-safe, 2 dp) before totals,
  balances, discounts and change are derived.
- UI display must never accumulate raw floats; the server remains the single source of
  truth and recomputes totals.

### 1.3 Draft semantics

- Draft bills no longer show an owed amount in red with a green tick. Drafts show
  “Not yet issued”.

### 1.4 Receipt / bill print

- Branded centred receipt: logo, `LOVE LAUNDRY` head, Bill No, Unique Code, customer /
  priority / expected meta, itemised lines, totals, payment summary, footer.
- Footer credits: website (`www.lovelaundry.lk`) and software creator
  (Rasindu Dulshan Siriwardhana).
- Print sizes chooser: 60 / 80 / 100 / 120 mm, A4, A3, A5 — receipt width follows the
  selected size via `--pos-receipt-width` and `@page { size: … }`.

### 1.5 POS notes envelope

- Persisted notes use the `[[LL_POS_META]] … [[LL_POS_META]]` JSON envelope. The
  parser is hardened against non-string payloads (regression-tested).

## 2. Client persistence keys added / changed

| Key | Purpose | Owner |
| --- | --- | --- |
| `ll-pos-draft-v1` | Current open POS order (unchanged key). | POS |
| `ll-pos-held-carts-v1` | Held carts (`PosDraft[]`) — F8 hold/resume. | POS |
| `ll-bills-view` | Bills list Card/Table preference. | Bills |

## 3. Data / rollout compatibility

1. Deploy the redesigned frontend first; backend contract (`Decimal` money, server bill
   numbering, idempotency, atomic transactions, status machine) can lag during rollout.
2. Legacy persisted drafts may hold floating-point money values; coerce through
   `roundMoney` / `toPaisa` on read before totals are computed.
3. Old print CSS widths (80 mm hard-coded) replaced by size tokens — verify receipts in
   all selected sizes after upgrade.
4. Non-string `notes` values now degrade gracefully (no crash) instead of throwing.

## 4. Backend dependencies (separate service repo, not yet changed here)

- `Decimal` money columns (not float / double).
- Idempotency keys for shop-bill creation (`X-Idempotency-Key`).
- Atomic order/bill/payment transactions with locking.
- Status machine: PROCESSING / COLLECTION / PAYMENT dimensions (laundry completion is
  independent of collection/payment).
- Item-level completion & collection endpoints (per-line quantities already additive on
  the client; server must support multiple lines of the same item).
- Server-side single source of truth for totals + recalculation on payment/collection.

## 5. Verification baseline for this programme

- `npx vitest run` — green (156 tests across 18 files).
- `npx tsc -b`, `npm run build`, `npx oxlint`, `git diff --check` — green.
- Commit chain (nested repo): `02fc224 → f1f7c6e`.

## 6. Rollback

- Frontend-only changes revert via `git revert <sha>`; persisted client keys are additive
  and non-destructive. Backend changes (when landed) require coordinated deploy order.
