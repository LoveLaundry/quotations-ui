import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HierarchyTree, { type HierarchyTreeProps } from './hierarchy-tree'
import type { PlatformHierarchyData } from '../services/hierarchy.service'
import {
  ROOT_NODE_KEY,
  categoryNodeKey,
  entityNodeKey,
  laundryNodeKey,
} from '../lib/platform-tree'

const data = {
  platform_admin: { user_name: 'Platform Administrator', role: 'PLATFORM_ADMIN', status: 'ACTIVE' },
  stats: {
    total_laundries: 1,
    active_laundries: 1,
    total_hotels: 1,
    total_shops: 1,
    total_users: 2,
    total_quotations: 1,
    linked_quotations: 0,
    unlinked_quotations: 1,
  },
  laundries: [
    {
      id: 'db-1',
      laundry_id: 'LL-01',
      name: 'Central Laundry',
      status: 'ACTIVE',
      location: 'Colombo',
      hotels: [
        {
          id: 'db-h1',
          hotel_id: 'HTL-01',
          name: 'Hotel One',
          hotel_code: 'H1',
          status: 'ACTIVE',
          location: 'Negombo',
          assigned_users: [{ user_name: 'Hotel Admin' }],
          linked_quotations: [],
          stats: { quotations_count: 0, users_count: 1 },
        },
      ],
      shops: [
        {
          id: 'db-s1',
          shop_id: 'SHOP-01',
          name: 'Shop One',
          shop_code: 'S1',
          status: 'ACTIVE',
          assigned_users: [{ user_name: 'Shop Admin' }],
          stats: { users_count: 1 },
        },
      ],
      assigned_users: [{ id: 'db-u1', auth_id: 'AUTH-1', user_name: 'Laundry Admin', role_id: 'ADMIN', status: 'ACTIVE' }],
      quotations: [
        {
          id: 'Q-1',
          client_name: 'Hotel One',
          quotation_title: 'Annual rate card',
          status: 'ACTIVE',
          line_items: [],
          tag: 'hotel',
        },
      ],
      stats: {
        hotels_count: 1,
        shops_count: 1,
        users_count: 1,
        quotations_count: 1,
        linked_quotations_count: 0,
        unlinked_quotations_count: 1,
      },
    },
  ],
  unlinked_quotations: [],
} as unknown as PlatformHierarchyData

const laundryId = 'LL-01'
const keys = {
  [ROOT_NODE_KEY]: true,
  [laundryNodeKey(laundryId)]: true,
  [categoryNodeKey(laundryId, 'hotels')]: true,
  [categoryNodeKey(laundryId, 'quotations')]: true,
  [categoryNodeKey(laundryId, 'shops')]: true,
  [categoryNodeKey(laundryId, 'users')]: true,
}

function renderTree() {
  const props: HierarchyTreeProps = {
    data,
    expandedNodes: keys,
    selectedKey: entityNodeKey('hotels', laundryId, 'HTL-01'),
    searchQuery: '',
    onToggle: () => {},
    onSelect: () => {},
    onInspect: () => {},
    onLink: () => {},
    onUnlink: () => {},
    onSupportEntry: () => {},
  }
  return renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(HierarchyTree, props)),
  )
}

describe('HierarchyTree', () => {
  it('renders the root, tenant, category and entity levels as real tree nodes', () => {
    const markup = renderTree()
    expect(markup).toContain(`data-node-key="${ROOT_NODE_KEY}"`)
    expect(markup).toContain(`data-node-key="${laundryNodeKey(laundryId)}"`)
    expect(markup).toContain(`data-node-key="${categoryNodeKey(laundryId, 'hotels')}"`)
    expect(markup).toContain(`data-node-key="${entityNodeKey('hotels', laundryId, 'HTL-01')}"`)
    expect(markup).toContain('tree-connector')
    expect(markup).toContain('tree-children')
  })

  it('preserves entity details and existing navigation actions', () => {
    const markup = renderTree()
    expect(markup).toContain('Hotel One')
    expect(markup).toContain('Hotel administrators')
    expect(markup).toContain('Shop administrators')
    expect(markup).toContain('Contract price lists')
    expect(markup).toContain('href="/hotels"')
    expect(markup).toContain('href="/quotations/Q-1"')
    expect(markup).toContain('href="/support/hotels/HTL-01"')
  })

  it('marks the selected node and its ancestor path', () => {
    const markup = renderTree()
    const hotelKey = entityNodeKey('hotels', laundryId, 'HTL-01')
    expect(markup).toContain(`data-node-key="${hotelKey}"`)
    expect(markup).toContain('class="tree-node tree-node--hotel is-selected"')
    expect(markup).toContain('class="tree-node tree-node--hotels is-ancestor"')
    expect(markup).toContain('class="tree-node tree-node--laundry is-ancestor"')
  })
})
