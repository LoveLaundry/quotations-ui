# Laundry POS (`/pos`)

A full-screen checkout workspace for counter staff. The left side is an order
workspace (customer, services, catalogue, item lines, independent status
dimensions). The right side is a fixed calculator-style billing panel. There is
no admin-form workflow and no navigation away from the screen while building an
order.

## Access

`/pos` is registered in `src/config/route-meta.ts` as an admin/manager route and
mounted under `ManagerRoute` in `src/routes/index.tsx`. STAFF sessions are not
granted the backend `bill:write` capability, so they are intentionally excluded.
POS order + payment routes in `shop_bills.py` require `bill:write`.

`AppShell` detects the `fullScreen` route flag and hides the sidebar, top bar,
ambient geometry and offline controls for this one route. A "Back to workspace"
control lives inside the POS page.

## Data flow

| Concern | Source |
| --- | --- |
| Customers and customer rates | `customersApi` (`/api/management/api/customers`) |
| Catalogue items and categories | `itemsApi` (`/api/management/api/items`) |
| Quotation price lists | `quotationService.listQuotations()` |
| Orders and numbering | `shopBillService.create()` / `update()` |
| Payments | `shopBillService.recordPayment()` |
| Payment history | `shopBillService.getPaymentHistory()` |

The shop bill is the authoritative order record. Server-generated bill numbers
are used; the POS never supplies `bill_number`.

### Operational metadata

The bill service has no item-level completion/collection columns. The POS
serialises that state into the bill's `notes` field using a bounded marker:

```
human-readable instructions

[[LL_POS_META]]{...}[[/LL_POS_META]]
```

`lib/pos.ts` owns serialisation, parsing and normalisation. Every status write
goes through the real tenant-scoped bill API, so the existing notes history
still records the change.

### Independent status dimensions

- **Laundry processing** — `PENDING`, `IN_PROGRESS`, `PARTIALLY_COMPLETED`, `COMPLETED`
- **Customer collection** — `NOT_COLLECTED`, `PARTIALLY_COLLECTED`, `FULLY_COLLECTED`
- **Payment** — `UNPAID`, `PARTIALLY_PAID`, `FULLY_PAID`, refund states

Completing the laundry never marks an item collected. Collections are stored as
individual events with their own receipt number, timestamp and actor. A partially
collected order stays in the `PARTIAL` attention bucket even after processing is
complete.

Bill status mapping:
- fully collected → `DELIVERED`
- laundry complete → `READY_FOR_DELIVERY`
- any other in-progress state → `PROCESSING`

## Keypad

The keypad is context-aware. Clicking a quantity, unit price, line discount,
bill discount, extra charges or amount-paid field targets that value. Digits are
appended as strings so half-typed values such as `0.` survive. Quantities reject
decimals; discount percentages are capped at 100.

Shortcuts:

- `Ctrl/Cmd + S` — save the current order
- `F2` — target the amount-paid field
- `Alt + 1/2/3` — switch between New order, Attention board and Collections

## Duplicate prevention

Client-side locks (`savingRef`, `payingRef`) stop double clicks from firing two
writes. Create and payment requests also carry `X-Idempotency-Key`, generated
once per save attempt and reused on retry. The current bill service ignores the
header; server-side de-duplication is still a backend task.

## Draft persistence

The in-progress draft is stored under `ll-pos-draft-v1` in local storage, so
switching tabs or reloading the route does not discard entered data. **Reset**
clears it.

## Tests

Pure POS logic is covered by `lib/pos.test.ts`:

```bash
npm test
```
