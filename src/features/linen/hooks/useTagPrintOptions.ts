import { useState } from 'react'
import { resolveTagPrintOptions, type TagPrintOptions } from '../lib/tag-print'

/**
 * Shared print configuration for every linen tag print entry point
 * (Tag Generator + Inventory bulk print). One source of truth so a batch
 * printed from the inventory keeps the operator's chosen template/dimension.
 *
 * Defaults reproduce the reference identification label (600 x 900 design
 * canvas, 1 x 1.5 in at 600 DPI): white card, thin red rounded border, heart
 * mark and script brand on top, a large QR, then the UID and hotel name.
 */
export const DEFAULT_TAG_PRINT_OPTIONS: TagPrintOptions = {
  template: 'love',
  tagWidthMm: 25.4,
  tagHeightMm: 38.1,
  tagPaddingMm: 0,
  tagMarginRightMm: 2,
  tagMarginBottomMm: 3,
  attachGapMm: 0,
  qrSize: 60,
  middle: 'qr',
  showBarcode: true,
  showHotelName: true,
  showId: true,
  pageSize: 'A4',
  marginMm: 8,
  border: 'none',
  borderRadiusMm: 0,
}

export function useTagPrintOptions() {
  const [options, setOptions] = useState<TagPrintOptions>(DEFAULT_TAG_PRINT_OPTIONS)
  const resolved = resolveTagPrintOptions(options)
  return { options, setOptions, resolved }
}
