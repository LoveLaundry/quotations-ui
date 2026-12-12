import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SchemaGraph, type SchemaGraphData } from './schema-graph'

const documentGraph: SchemaGraphData = {
  engine: 'mongodb',
  engine_kind: 'document',
  duration_ms: 128,
  cached: false,
  connections: [
    {
      id: 'mongodb',
      engine: 'mongodb',
      kind: 'document',
      role: 'primary',
      status: 'ok',
      masked_url: 'mongodb+srv://***@cluster.mongodb.net/love',
      database: 'love',
      latency_ms: 2,
      entity_count: 2,
      inspected: true,
    },
    {
      id: 'postgres',
      engine: 'postgres',
      kind: 'relational',
      role: 'secondary',
      status: 'configured',
      masked_url: null,
      inspected: false,
    },
  ],
  entities: [
    {
      id: 'mongodb:client_accounts',
      name: 'client_accounts',
      connection_id: 'mongodb',
      engine: 'mongodb',
      engine_kind: 'document',
      approx_count: 1200,
      tenant_owned: true,
      field_count: 4,
      index_count: 2,
      degree: 2,
      fields: [
        { name: '_id', type: 'ObjectId', primary_key: true },
        { name: 'laundry_id', type: 'str', reference: true },
        { name: 'secret_token', type: 'str', sensitive: true },
        { name: 'address', type: 'document', embedded: true, nested: ['city', 'laundry_id'] },
      ],
    },
    {
      id: 'mongodb:laundries',
      name: 'laundries',
      connection_id: 'mongodb',
      engine: 'mongodb',
      engine_kind: 'document',
      approx_count: 40,
      control_plane: true,
      field_count: 2,
      degree: 1,
      fields: [
        { name: '_id', type: 'ObjectId', primary_key: true },
        { name: 'laundry_id', type: 'str' },
      ],
    },
  ],
  relationships: [
    {
      id: 'a',
      source: 'mongodb:client_accounts',
      source_entity: 'client_accounts',
      source_fields: ['laundry_id'],
      target: 'mongodb:laundries',
      target_entity: 'laundries',
      target_fields: ['laundry_id'],
      kind: 'reference',
      cardinality: 'n-1',
    },
    {
      id: 'b',
      source: 'mongodb:client_accounts',
      source_entity: 'client_accounts',
      source_fields: ['laundry_id'],
      target: 'mongodb:laundries',
      target_entity: 'laundries',
      target_fields: ['laundry_id'],
      kind: 'embedded',
      via: 'address.laundry_id',
    },
  ],
  stats: { entities: 2, relationships: 2, by_kind: { reference: 1, embedded: 1 }, isolated_count: 0 },
}

describe('SchemaGraph', () => {
  it('renders every connection band with masked connection data', () => {
    const html = renderToStaticMarkup(<SchemaGraph data={documentGraph} />)
    expect(html).toContain('mongodb')
    expect(html).toContain('mongodb+srv://***@cluster.mongodb.net/love')
    expect(html).toContain('postgres')
    expect(html).toContain('configured')
    expect(html).toContain('Configured connection - schema browsing runs against the primary engine only.')
  })

  it('renders both entities in the document collection view', () => {
    const html = renderToStaticMarkup(<SchemaGraph data={documentGraph} />)
    expect(html.match(/data-sg-node="true"/g)?.length).toBe(2)
    expect(html).toContain('client_accounts')
    expect(html).toContain('ObjectId')
    expect(html).toContain('PK')
  })

  it('draws an edge per relationship and never leaks sensitive values', () => {
    const html = renderToStaticMarkup(<SchemaGraph data={documentGraph} />)
    expect(html.match(/class="sg-edge /g)?.length).toBe(2)
    expect(html).toContain('kind-reference')
    expect(html).toContain('kind-embedded')
    expect(html).toContain('secret_token ••••')
    expect(html).not.toContain('secret_token"')
  })

  it('explains inferred links for document engines', () => {
    const html = renderToStaticMarkup(<SchemaGraph data={documentGraph} />)
    expect(html).toContain('Document engine: links inferred from reference fields, arrays and embedded documents')
    expect(html).toContain('scanned in 128 ms')
  })

  it('shows an explicit empty state instead of a blank canvas', () => {
    const html = renderToStaticMarkup(
      <SchemaGraph data={{ engine: 'mongodb', engine_kind: 'document', entities: [], relationships: [] }} />,
    )
    expect(html).toContain('No entities to diagram')
  })

  it('warns when a scan was truncated by the time budget', () => {
    const html = renderToStaticMarkup(
      <SchemaGraph data={{ ...documentGraph, partial: true, skipped_entities: ['orders', 'bills'] }} />,
    )
    expect(html).toContain('Partial scan.')
    expect(html).toContain('orders, bills')
  })
})
