import { useState } from 'react'
import { resolveTagPrintOptions, type TagPrintOptions } from '../lib/tag-print'

/**
 * Shared print configuration for every linen tag print entry point
 * (Tag Generator + Inventory bulk print). One source of truth so a batch
 * printed from the inventory keeps the operator's chosen template/dimension.
 *
 * Defaults reproduce the production reference label: vertical rounded sheet,
 * circular logo + floral ornaments top, QR middle, CODE128 bottom, UID + org
 * name, Love Laundry branded template.
 */
export const DEFAULT_TAG_PRINT_OPTIONS: TagPrintOptions = {
  template: 'love',
  tagWidthMm: 45,
  tagHeightMm: 70,
  tagPaddingMm: 3,
  tagMarginRightMm: 2,
  tagMarginBottomMm: 3,
  attachGapMm: 1,
  qrSize: 60,
  middle: 'qr',
  showBarcode: true,
  showHotelName: true,
  showId: true,
  pageSize: 'A4',
  marginMm: 8,
  border: '2px solid #000000',
  borderRadiusMm: 2,
  ornaments: true,
}

export function useTagPrintOptions() {
  const [options, setOptions] = useState<TagPrintOptions>(DEFAULT_TAG_PRINT_OPTIONS)
  const resolved = resolveTagPrintOptions(options)
  return { options, setOptions, resolved }
}
