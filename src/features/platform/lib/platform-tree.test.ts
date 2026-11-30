import { describe, expect, it } from 'vitest'
import {
  ROOT_NODE_KEY,
  categoryNodeKey,
  entityNodeKey,
  laundryNodeKey,
  nodeAncestry,
  nodeKeyParts,
  nodeRelation,
} from './platform-tree'

describe('platform tree node keys', () => {
  it('keeps punctuation in live IDs inside a single key part', () => {
    const laundry = laundryNodeKey('laundry/one›two')
    expect(nodeKeyParts(laundry)).toEqual(['laundry', 'laundry/one›two'])
  })

  it('derives the full root → tenant → category → entity ancestry', () => {
    const laundryId = 'LL-01'
    const hotelId = 'HTL-99'
    const laundry = laundryNodeKey(laundryId)
    const category = categoryNodeKey(laundryId, 'hotels')
    const entity = entityNodeKey('hotels', laundryId, hotelId)

    expect(nodeAncestry(entity)).toEqual([ROOT_NODE_KEY, laundry, category, entity])
    expect(nodeAncestry(category)).toEqual([ROOT_NODE_KEY, laundry, category])
    expect(nodeAncestry(laundry)).toEqual([ROOT_NODE_KEY, laundry])
  })

  it('classifies selected, ancestor and descendant nodes', () => {
    const category = categoryNodeKey('LL-01', 'quotations')
    const entity = entityNodeKey('quotations', 'LL-01', 42)

    expect(nodeRelation(entity, entity)).toBe('selected')
    expect(nodeRelation(category, entity)).toBe('ancestor')
    expect(nodeRelation(entity, category)).toBe('descendant')
    expect(nodeRelation(laundryNodeKey('LL-02'), entity)).toBe('none')
  })
})
