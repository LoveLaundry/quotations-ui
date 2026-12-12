import type {
  DailyRecordsResponse,
  LinenBalanceGroup,
  ReceiptItem,
} from './types'

// ── Text helpers ──────────────────────────────────────────────────────────────
export function squash(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

export function normLabel(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function haystack(group: LinenBalanceGroup): string {
  return squash(`${group.category} ${group.item_type} ${group.size} ${group.color}`)
}

// ── Page 1 — Daily Balance Record rows ────────────────────────────────────────
// Fixed row order mirrors the paper A3 form. `kind` is matched against the
// squashed linen fields; `variant` picks the size/colour sub-row.

const BALANCE_KIND_ORDER: { kind: string; label: string; variants?: string[] }[] = [
  { kind: 'bedsheet', label: 'Bed Sheets', variants: ['S', 'D'] },
  { kind: 'duvetcover', label: 'Duvet Covers', variants: ['S', 'D'] },
  { kind: 'pillowcase', label: 'Pillow Cases' },
  { kind: 'pillowprotector', label: 'Pillow Protectors' },
  { kind: 'mattressprotector', label: 'Mattress Protectors' },
  { kind: 'bedrunner', label: 'Bed Runners' },
  { kind: 'bedcover', label: 'Bed Covers' },
  { kind: 'blanket', label: 'Blankets' },
  { kind: 'bedside rug', label: 'Bedside Rugs' },
  { kind: 'cushioncover', label: 'Cushion Covers' },
  { kind: 'rexing', label: 'Rexing Cushion Cover' },
  { kind: 'balconycurtain', label: 'Balcony Curtains' },
  { kind: 'roomcurtain', label: 'Room Curtains' },
  { kind: 'curtain', label: 'Curtains' },
  { kind: 'bathtowel', label: 'Bath Towels' },
  { kind: 'facetowel', label: 'Face Towels' },
  { kind: 'handtowel', label: 'Hand Towels' },
  { kind: 'pooltowel', label: 'Pool Towels' },
  { kind: 'bathmat', label: 'Bath Mats' },
  { kind: 'bathrobe', label: 'Bath Robes' },
  { kind: 'spabedsheet', label: 'SPA Bed Sheets' },
  { kind: 'spabathtowel', label: 'SPA Bath Towels' },
  { kind: 'spafacetowel', label: 'SPA Face Towels' },
  { kind: 'spahandtowel', label: 'SPA Hand Towels' },
  { kind: 'spabathmat', label: 'SPA Bath Mats' },
]

// Colour-variant families: one row per colour used on the paper form.
const BALANCE_COLOR_FAMILIES: { kind: string; prefix: string; colors: string[] }[] = [
  { kind: 'napkin', prefix: 'Napkins', colors: ['White', 'Black', 'Brown', 'Maroon', 'Batik', 'Red', 'Ash', 'Orange'] },
  { kind: 'tablecloth', prefix: 'Table Clothes', colors: ['White', 'Black', 'Brown', 'Maroon', 'Batik', 'Red', 'Ash', 'Orange'] },
  { kind: 'tablemat', prefix: 'Table Mats', colors: [] },
  { kind: 'tablerunner', prefix: 'Table Runners', colors: [] },
  { kind: 'traycloth', prefix: 'Tray Clothes', colors: [] },
  { kind: 'slipcloth', prefix: 'Slip Clothes', colors: [] },
  { kind: 'settingcloth', prefix: 'Setting Clothes', colors: ['White', 'Black'] },
  { kind: 'chaircover', prefix: 'Chair Covers', colors: ['White', 'Black'] },
  { kind: 'shirt', prefix: 'Shirts', colors: [] },
  { kind: 'tshirt', prefix: 'T-Shirts', colors: [] },
  { kind: 'trouser', prefix: 'Trousers', colors: [] },
  { kind: 'short', prefix: 'Shorts', colors: [] },
  { kind: 'blouse', prefix: 'Blouses', colors: [] },
  { kind: 'wraparound', prefix: 'Wraparounds', colors: [] },
  { kind: 'chefcoat', prefix: 'Chef Coats', colors: ['White', 'Black'] },
  { kind: 'chefhat', prefix: 'Chef Hats', colors: [] },
  { kind: 'apron', prefix: 'Aprons', colors: [] },
  { kind: 'overall', prefix: 'Overalls', colors: [] },
  { kind: 'cap', prefix: 'Caps', colors: [] },
  { kind: 'tie', prefix: 'Ties', colors: [] },
  { kind: 'sarong', prefix: 'Sarongs', colors: [] },
  { kind: 'duster', prefix: 'Dusters', colors: [] },
  { kind: 'mophead', prefix: 'Mop Heads', colors: [] },
  { kind: 'santakit', prefix: 'Santa Kits', colors: [] },
  { kind: 'frillcloth', prefix: 'Frill Cloths', colors: [] },
  { kind: 'satincloth', prefix: 'Satin Clothes', colors: [] },
]

// Ordered alias → kind. First match wins; keep specific phrases before
// generic ones (e.g. `spabathtowel` before `bathtowel`).
const KIND_ALIASES: [string, string][] = [
  ['spabedsheet', 'spabedsheet'],
  ['spabathtowel', 'spabathtowel'],
  ['spafacetowel', 'spafacetowel'],
  ['spahandtowel', 'spahandtowel'],
  ['spabathmat', 'spabathmat'],
  ['rexing', 'rexing'],
  ['bedside rug', 'bedside rug'],
  ['balcony curtain', 'balconycurtain'],
  ['room curtain', 'roomcurtain'],
  ['mattress protector', 'mattressprotector'],
  ['pillow protector', 'pillowprotector'],
  ['duvet cover', 'duvetcover'],
  ['pillow case', 'pillowcase'],
  ['bed sheet', 'bedsheet'],
  ['bedsheet', 'bedsheet'],
  ['bed runner', 'bedrunner'],
  ['bed cover', 'bedcover'],
  ['cushion cover', 'cushioncover'],
  ['face towel', 'facetowel'],
  ['hand towel', 'handtowel'],
  ['pool towel', 'pooltowel'],
  ['bath towel', 'bathtowel'],
  ['bath mat', 'bathmat'],
  ['bathrobe', 'bathrobe'],
  ['bath robe', 'bathrobe'],
  ['blanket', 'blanket'],
  ['curtain', 'curtain'],
  ['napkin', 'napkin'],
  ['table cloth', 'tablecloth'],
  ['table mat', 'tablemat'],
  ['table runner', 'tablerunner'],
  ['tray cloth', 'traycloth'],
  ['slip cloth', 'slipcloth'],
  ['setting cloth', 'settingcloth'],
  ['chair cover', 'chaircover'],
  ['tshirt', 'tshirt'],
  ['t shirt', 'tshirt'],
  ['chef coat', 'chefcoat'],
  ['chef hat', 'chefhat'],
  ['mop head', 'mophead'],
  ['santa kit', 'santakit'],
  ['frill cloth', 'frillcloth'],
  ['satin cloth', 'satincloth'],
  ['wraparound', 'wraparound'],
  ['overall', 'overall'],
  ['blouse', 'blouse'],
  ['trouser', 'trouser'],
  ['short', 'short'],
  ['shirt', 'shirt'],
  ['apron', 'apron'],
  ['cap', 'cap'],
  ['tie', 'tie'],
  ['sarong', 'sarong'],
  ['duster', 'duster'],
]

function matchKind(hay: string): string | null {
  // squash removes spaces, so compare against squashed aliases.
  for (const [alias, kind] of KIND_ALIASES) {
    if (hay.includes(squash(alias))) return kind
  }
  return null
}

function sizeVariant(group: LinenBalanceGroup): 'S' | 'D' | null {
  const size = normLabel(group.size)
  const item = normLabel(group.item_type)
  if (['s', 'single', 'sm', 'small'].includes(size)) return 'S'
  if (['d', 'double', 'db', 'large', 'lg', 'king', 'queen'].includes(size)) return 'D'
  const text = `${size} ${item}`
  if (/\b(single|small)\b/.test(text)) return 'S'
  if (/\b(double|large|king|queen)\b/.test(text)) return 'D'
  return null
}

function colorVariant(group: LinenBalanceGroup): string | null {
  const text = normLabel(`${group.color} ${group.item_type} ${group.size}`)
  for (const c of ['white', 'black', 'brown', 'maroon', 'batik', 'red', 'ash', 'orange']) {
    if (new RegExp(`\\b${c}\\b`).test(text)) return c[0].toUpperCase() + c.slice(1)
  }
  return null
}

export interface BalanceMatrixRow {
  key: string
  label: string
  cells: Record<string, number>
  total: number
}

export function linenGroupLabel(group: LinenBalanceGroup): string {
  const parts = [group.category, group.item_type, group.size, group.color]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
  return parts.join(' · ') || group.client_name || 'Unclassified'
}

export function classifyBalanceGroup(group: LinenBalanceGroup): { key: string; label: string } {
  const hay = haystack(group)
  const kind = matchKind(hay)

  if (kind) {
    const base = BALANCE_KIND_ORDER.find((r) => r.kind === kind)
    const family = BALANCE_COLOR_FAMILIES.find((f) => f.kind === kind)

    if (base?.variants) {
      const v = sizeVariant(group)
      if (v === 'S' || v === 'D') {
        return { key: `${kind}:${v}`, label: `${base.label} (${v})` }
      }
      // Bedsheets/duvet covers with an unrecognised size still get their own row.
      return { key: `custom:${squash(linenGroupLabel(group))}`, label: linenGroupLabel(group) }
    }
    if (family && family.colors.length) {
      const c = colorVariant(group)
      if (c) return { key: `${kind}:${squash(c)}`, label: `${family.prefix} ${c}` }
      return { key: `custom:${squash(linenGroupLabel(group))}`, label: linenGroupLabel(group) }
    }
    if (base) return { key: kind, label: base.label }
    if (family) return { key: kind, label: family.prefix }
  }
  return { key: `custom:${squash(linenGroupLabel(group))}`, label: linenGroupLabel(group) }
}

export function buildBalanceMatrix(groups: LinenBalanceGroup[]): {
  rows: BalanceMatrixRow[]
  locations: string[]
} {
  const rowDefs: { key: string; label: string }[] = []
  const seen = new Set<string>()
  const push = (key: string, label: string) => {
    if (seen.has(key)) return
    seen.add(key)
    rowDefs.push({ key, label })
  }

  for (const r of BALANCE_KIND_ORDER) {
    if (r.variants) {
      for (const v of r.variants) push(`${r.kind}:${v}`, `${r.label} (${v})`)
    } else {
      push(r.kind, r.label)
    }
  }
  for (const f of BALANCE_COLOR_FAMILIES) {
    if (f.colors.length) {
      for (const c of f.colors) push(`${f.kind}:${squash(c)}`, `${f.prefix} ${c}`)
    } else {
      push(f.kind, f.prefix)
    }
  }

  const rows = new Map<string, BalanceMatrixRow>()
  const locations = new Set<string>()
  for (const g of groups) {
    const { key, label } = classifyBalanceGroup(g)
    if (!rows.has(key)) rows.set(key, { key, label, cells: {}, total: 0 })
    const row = rows.get(key)!
    const client = g.client_name || 'Unknown'
    row.cells[client] = (row.cells[client] ?? 0) + g.count
    row.total += g.count
    locations.add(client)
  }

  // Template order first, then any dynamic rows that real data produced.
  const ordered = rowDefs
    .map((d) => rows.get(d.key))
    .filter((r): r is BalanceMatrixRow => Boolean(r) && r!.total > 0)
  const extras = [...rows.values()].filter(
    (r) => r.key.startsWith('custom:') && !rowDefs.some((d) => d.key === r.key)
  )
  return { rows: [...ordered, ...extras], locations: [...locations].sort() }
}

// ── Page 2 — Hotel pieces received columns ────────────────────────────────────
export const RECEIPT_COLUMNS = [
  { key: 'bedsheets', label: 'Bed Sheets' },
  { key: 'duvetcovers', label: 'Duvet Covers' },
  { key: 'pillowcases', label: 'Pillow Cases' },
  { key: 'bathtowels', label: 'Bath Towels' },
  { key: 'facetowels', label: 'Face Towels' },
  { key: 'bathmats', label: 'Bath Mats' },
  { key: 'handtowels', label: 'Hand Towels' },
  { key: 'pooltowels', label: 'Pool Towels' },
  { key: 'napkins', label: 'Napkins' },
  { key: 'tablecloths', label: 'Table Clothes' },
  { key: 'shirts', label: 'Shirts' },
  { key: 'trousers', label: 'Trousers' },
  { key: 'chefcoats', label: 'Chef Coats' },
  { key: 'others', label: 'Others' },
] as const

const RECEIPT_ALIASES: [string, string][] = [
  ['spabedsheet', 'others'],
  ['spabathtowel', 'others'],
  ['spafacetowel', 'others'],
  ['spahandtowel', 'others'],
  ['spabathmat', 'others'],
  ['rexing', 'others'],
  ['bedside rug', 'others'],
  ['curtain', 'others'],
  ['pillow protector', 'others'],
  ['mattress protector', 'others'],
  ['bed runner', 'others'],
  ['bed cover', 'others'],
  ['cushion cover', 'others'],
  ['pool towel', 'pooltowels'],
  ['hand towel', 'handtowels'],
  ['face towel', 'facetowels'],
  ['bath towel', 'bathtowels'],
  ['bath mat', 'bathmats'],
  ['bathrobe', 'others'],
  ['duvet cover', 'duvetcovers'],
  ['pillow case', 'pillowcases'],
  ['bed sheet', 'bedsheets'],
  ['bedsheet', 'bedsheets'],
  ['napkin', 'napkins'],
  ['table cloth', 'tablecloths'],
  ['table mat', 'tablecloths'],
  ['table runner', 'tablecloths'],
  ['tray cloth', 'tablecloths'],
  ['slip cloth', 'tablecloths'],
  ['setting cloth', 'tablecloths'],
  ['chef coat', 'chefcoats'],
  ['chef hat', 'chefcoats'],
  ['tshirt', 'shirts'],
  ['t shirt', 'shirts'],
  ['shirt', 'shirts'],
  ['trouser', 'trousers'],
  ['short', 'trousers'],
  ['pant', 'trousers'],
  ['blouse', 'others'],
  ['wraparound', 'others'],
  ['apron', 'others'],
  ['overall', 'others'],
  ['cap', 'others'],
  ['tie', 'others'],
  ['sarong', 'others'],
  ['duster', 'others'],
  ['mop', 'others'],
  ['santa', 'others'],
  ['frill', 'others'],
  ['satin', 'others'],
]

export function classifyReceiptItem(item: ReceiptItem): string {
  const hay = squash(`${item.item_name} ${item.specification ?? ''}`)
  for (const [alias, col] of RECEIPT_ALIASES) {
    if (hay.includes(squash(alias))) return col
  }
  return 'others'
}

export interface ReceiptMatrixRow {
  client_name: string
  cells: Record<string, number>
  total_pcs: number
  income: number
}

export function buildReceiptMatrix(
  rows: DailyRecordsResponse['hotel_receipts']['rows']
): { columns: typeof RECEIPT_COLUMNS; rows: ReceiptMatrixRow[]; totals: Record<string, number> } {
  const matrix = rows.map((r) => {
    const cells: Record<string, number> = {}
    for (const col of RECEIPT_COLUMNS) cells[col.key] = 0
    for (const item of r.items ?? []) {
      cells[classifyReceiptItem(item)] += item.quantity
    }
    return {
      client_name: r.client_name,
      cells,
      total_pcs: r.total_pcs,
      income: r.income,
    }
  })
  const totals: Record<string, number> = {}
  for (const col of RECEIPT_COLUMNS) {
    totals[col.key] = matrix.reduce((s, r) => s + (r.cells[col.key] ?? 0), 0)
  }
  return { columns: RECEIPT_COLUMNS, rows: matrix, totals }
}

// ── Page 2 — Income / expense buckets ─────────────────────────────────────────
export interface ExpenseSummaryRow {
  category: string
  total: number
  count: number
}

export interface MgmtDailySummary {
  total_revenue?: number
  total_expenses?: number
  other_expense_total?: number
  salary_expense_total?: number
  net_profit?: number
}

export interface ExpenseBuckets {
  fuel: number
  chemical: number
  electricity: number
  water: number
  others: number
  total: number
}

function expenseBucketName(category: string): keyof Omit<ExpenseBuckets, 'total'> {
  const c = squash(category)
  if (c.includes('fuel') || c.includes('petrol') || c.includes('diesel')) return 'fuel'
  if (c.includes('chemical') || c.includes('detergent') || c.includes('soap')) return 'chemical'
  if (c.includes('electric')) return 'electricity'
  if (c.includes('water')) return 'water'
  return 'others'
}

export function buildExpenseBuckets(
  summary: ExpenseSummaryRow[] | undefined,
  mgmtDaily: MgmtDailySummary | undefined
): ExpenseBuckets {
  const buckets: ExpenseBuckets = { fuel: 0, chemical: 0, electricity: 0, water: 0, others: 0, total: 0 }
  for (const row of summary ?? []) {
    const bucket = expenseBucketName(row.category)
    buckets[bucket] += row.total ?? 0
  }
  // Salaries and any uncategorized spend land in "Others" so the five printed
  // rows always add up to the ledger total.
  const ledgerTotal = mgmtDaily?.total_expenses ?? 0
  const named = buckets.fuel + buckets.chemical + buckets.electricity + buckets.water + buckets.others
  buckets.others += Math.max(0, ledgerTotal - named)
  buckets.total = ledgerTotal || named
  return buckets
}


