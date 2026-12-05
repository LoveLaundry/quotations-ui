import { useSyncExternalStore } from 'react'
import type { PrintableTag } from './tag-print'

/**
 * Client-side record of the tags the operator actually handed to the printer.
 *
 * The printer itself is a browser print dialog, so there is no server-side
 * "printed" event to hook yet; this module is the single source of truth the UI
 * reads from so a bulk print from the inventory marks exactly the tags that
 * left for the linen cycle, everywhere the registry is observed.
 */

export interface PrintedTagRecord {
 linen_id: string
 printed_at: string
 hotel_name?: string
}

let state: PrintedTagRecord[] = []
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
 return () => { listeners.delete(listener) }
}

function getSnapshot(): PrintedTagRecord[] {
 return state
}

function getServerSnapshot(): PrintedTagRecord[] {
 return []
}

export function usePrintedTags(): PrintedTagRecord[] {
 return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

export function isPrinted(linenId: string): boolean {
 const needle = (linenId ?? '').trim().toUpperCase()
 if (!needle) return false
 return state.some(record => record.linen_id.trim().toUpperCase() === needle)
}

/** Mark a whole print batch as printed. Already-recorded tags are not re-logged. */
export function markPrintedBatch(tags: PrintableTag[]): void {
 const now = new Date().toISOString()
 const additions = tags
 .filter(tag => tag && tag.linen_id && !state.some(record => record.linen_id === tag.linen_id))
 .map(tag => ({ linen_id: tag.linen_id, printed_at: now, hotel_name: tag.hotel_name }))
 if (additions.length === 0) return
 state = [...state, ...additions]
 listeners.forEach(listener => listener())
}

export function clearPrintedTags(): void {
 state = []
 listeners.forEach(listener => listener())
}
