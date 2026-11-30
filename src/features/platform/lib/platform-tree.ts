/**
 * Stable keys for the platform connection tree.
 *
 * IDs come from the live hierarchy payload and may contain punctuation. They
 * are encoded so a key always maps to exactly one node, and the separator is
 * never confused with part of an ID.
 */

const SEP = '›'

export const ROOT_NODE_KEY = 'root'

export type TreeCategory = 'hotels' | 'quotations' | 'shops' | 'users'

export type NodeRelation = 'none' | 'selected' | 'ancestor' | 'descendant'

const encode = (value: string | number) => encodeURIComponent(String(value))

const decode = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export function laundryNodeKey(laundryId: string): string {
  return ['laundry', encode(laundryId)].join(SEP)
}

export function categoryNodeKey(laundryId: string, category: TreeCategory): string {
  return ['category', encode(laundryId), encode(category)].join(SEP)
}

export function entityNodeKey(
  category: TreeCategory,
  laundryId: string,
  entityId: string | number,
): string {
  return ['entity', encode(category), encode(laundryId), encode(entityId)].join(SEP)
}

export function nodeKeyParts(key: string): string[] {
  return key.split(SEP).map(decode)
}

/** Every key on the path from the platform root to this node, root first. */
export function nodeAncestry(key: string): string[] {
  if (key === ROOT_NODE_KEY) return [ROOT_NODE_KEY]

  const parts = nodeKeyParts(key)
  if (parts[0] === 'laundry') {
    return [ROOT_NODE_KEY, key]
  }
  if (parts[0] === 'category') {
    return [ROOT_NODE_KEY, laundryNodeKey(parts[1]), key]
  }
  if (parts[0] === 'entity') {
    return [
      ROOT_NODE_KEY,
      laundryNodeKey(parts[2]),
      categoryNodeKey(parts[2], parts[1] as TreeCategory),
      key,
    ]
  }
  return [ROOT_NODE_KEY]
}

export function nodeRelation(key: string, selectedKey: string | null): NodeRelation {
  if (!selectedKey) return 'none'
  if (key === selectedKey) return 'selected'
  // Entity keys are encoded by type rather than nested textually, so ancestry
  // is the only reliable way to recognise descendants.
  if (nodeAncestry(key).includes(selectedKey)) return 'descendant'
  if (nodeAncestry(selectedKey).includes(key)) return 'ancestor'
  return 'none'
}

export const CATEGORY_LABELS: Record<TreeCategory, string> = {
  hotels: 'Connected Hotels',
  quotations: 'Quotation Contracts & Price Lists',
  shops: 'Connected Shops & Outlets',
  users: 'Assigned Laundry Personnel',
}

export const CATEGORY_ORDER: TreeCategory[] = ['hotels', 'quotations', 'shops', 'users']
