import { useState } from 'react'
import { resolveTagPrintOptions, type TagPrintOptions } from '../lib/tag-print'

/** Shared print configuration for every linen tag print entry point
 * (Tag Generator + Inventory bulk print). One source of truth so a batch
 * printed from the inventory keeps the operator's chosen template/dimension. */
export const DEFAULT_TAG_PRINT_OPTIONS: TagPrintOptions = {
 template: 'classic',
 tagWidthMm: 63,
 tagHeightMm: 33,
 tagPaddingMm: 2.5,
 tagMarginRightMm: 1,
 tagMarginBottomMm: 2.5,
 attachGapMm: 0,
 qrSize: 50,
 middle: 'qr',
 showBarcode: true,
 showHotelName: true,
 showId: true,
 pageSize: 'A4',
 marginMm: 8,
 border: '2px solid #000000',
}

export function useTagPrintOptions() {
 const [options, setOptions] = useState<TagPrintOptions>(DEFAULT_TAG_PRINT_OPTIONS)
 const resolved = resolveTagPrintOptions(options)
 return { options, setOptions, resolved }
}
