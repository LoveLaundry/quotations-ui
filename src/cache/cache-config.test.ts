import { describe, expect, it } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { configureQueryDefaults, LIVE_SYNC_INTERVALS } from './cache-config'

describe('cross-screen operational sync defaults', () => {
 it('polls shared operational resources at their configured intervals while active', () => {
  const client = new QueryClient()
  configureQueryDefaults(client)

  for (const [resource, interval] of Object.entries(LIVE_SYNC_INTERVALS)) {
   const defaults = client.getQueryDefaults([resource])
   expect(defaults.refetchInterval).toBe(interval)
   expect(defaults.refetchIntervalInBackground).toBe(false)
  }
 })
})
