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

Actor attribution (`lib/pos-actor.ts`): audit and collection entries are
attributed to the signed-in user (display name, then email, then account id),
resolved at write time and never left blank. Legacy entries with a missing
actor are shown as `POS operator` — never re-attributed to the current viewer.
The bill service additionally records the authenticated `auth_id` server-side
via `log_audit`.

Audit log (`lib/pos-audit.ts`): the in-notes POS trail is normalised at every
boundary (`parsePosNotes`/`normaliseMeta`/`buildMeta`, the append in
`withAudit`, and again at render in the collection panel's Audit history).
Rows need an action — blank-action rows are dropped on read and refused on
write; duplicate ids keep only the newest copy; the trail is bounded to the
newest 100 entries (`POS_AUDIT_LIMIT`) everywhere, not only when appending.
Stored timestamps are preserved verbatim, so a legacy entry with a
missing/corrupt timestamp renders as `No timestamp recorded` rather than
being silently deleted or shown as `Invalid Date`. Server-side, the bill
service's single `log_audit` writer applies the same discipline: it trims
and requires `action`/`entity_type`/`entity_id` (a blank identifying field
writes nothing and returns `False`), stubs a blank actor as `system`,
preserves non-dict `details` under a `value` key, and stamps a trimmed
`laundry_id` only when one is actually present — which is how the
dashboard `/audit-logs` reader scopes each entry to its tenant.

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

Shortcuts (resolved by `lib/pos-keyboard.ts`; the page only acts on a
resolved action, so nothing is swallowed when a shortcut does not apply):

- `Ctrl/Cmd + S` — save the current order (also while typing in a field)
- `F2` — focus the product grid (New order tab only)
- `F4` — target the amount-paid field
- `F8` — hold the current cart
- `Esc` — clear the current keypad entry (outside text fields)
- `Alt + 1/2/3` — switch between New order, Attention board and Collections
- `0-9`, `.`, `Backspace` — type into the targeted keypad field from any
  non-text focus (e.g. after selecting a field button by keyboard);
  inside a text field they keep editing that text, and inside the
  on-screen keypad its own handler owns them
- `ArrowDown` in customer search — move into the customer results;
  `ArrowUp`/`ArrowDown`/`Home`/`End` move within the results

No POS shortcut fires while a modal dialog (Shortcuts / Held carts) is
open — the dialog owns the keyboard.

## Duplicate prevention

Client-side locks (`savingRef`, `payingRef`) stop double clicks from firing two
writes. Create and payment requests also carry `X-Idempotency-Key`, generated
once per save attempt and reused on retry. The current bill service ignores the
header; server-side de-duplication is still a backend task.

## Draft persistence

The in-progress draft is stored in local storage under an
organization-scoped key (`ll-pos-draft-v1:<laundry_id>`, held carts under
`ll-pos-held-carts-v1:<laundry_id>`), so switching tabs or reloading the
route does not discard entered data. **Reset** clears it.

Organization scoping (`lib/pos-org-scope.ts`): the scope is the signed-in
user's active laundry — the same identifier the bill service resolves from
the session claims (`resolve_laundry_id`), never from the request — the
same convention the offline cache uses in `src/cache/scope.ts`. Drafts and
held carts therefore never carry across a laundry switch or into another
organization's POS on a shared terminal, and the workspace remounts when
the active laundry changes. Drafts saved under the pre-scoping global keys
are not migrated (their organization cannot be known) and are simply left
behind.

## Loading, empty, and error states

Panel reads follow one precedence — error, then loading, then empty — so a
panel never claims data is absent while it is still arriving or while the
read actually failed. Failures render through the shared danger
`FormMessage` (`role="alert"`) in the panel that owns the data: customer
search and catalogue in the order workspace, saved orders in the attention
board, and payment history in the collection panel. The page passes every
failure through `safePosError` (0008) with a plain fallback before it
reaches the alert, so connection strings, credentials, tokens, and stack
traces never render. Rows already loaded stay visible instead of being
replaced by an error card. Save/payment failures surface in the billing
panel's `FormErrorSummary`.

## Tests

Pure POS logic is covered by `lib/pos.test.ts`:

```bash
npm test
```
