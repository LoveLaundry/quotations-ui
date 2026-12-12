export interface LinenBalanceGroup {
  client_name: string
  hotel_id?: string | null
  category: string
  item_type: string
  size: string
  color: string
  count: number
}

export interface ShopDeliveryRow {
  id: string
  bill_number?: string | null
  client_name?: string | null
  shop_code?: string | null
  total_quantity: number
  grand_total: number
  status?: string | null
  delivery_date?: string | null
}

export interface ReceiptItem {
  item_name: string
  specification?: string | null
  quantity: number
}

export interface HotelReceiptRow {
  client_name: string
  hotel_id?: string | null
  items: ReceiptItem[]
  total_pcs: number
  gate_passes: number
  income: number
}

export interface VehicleLog {
  id: string
  log_date: string
  vehicle_no: string
  driver?: string | null
  trips: number
  start_km?: number | null
  end_km?: number | null
  total_km?: number | null
  fuel_liters?: number | null
  fuel_amount?: number | null
  note?: string | null
}

export interface IncomeBucket {
  client_name: string
  account_type: 'hotel' | 'shop' | 'other'
  amount: number
}

export interface DailyRecordsResponse {
  date: string
  linen_balance: {
    locations: string[]
    groups: LinenBalanceGroup[]
  }
  shop_deliveries: {
    rows: ShopDeliveryRow[]
    total_pkgs: number
    total_amount: number
  }
  hotel_receipts: {
    rows: HotelReceiptRow[]
    total_pcs: number
    total_income: number
  }
  vehicle_logs: VehicleLog[]
  vehicle_fuel_total: number
  vehicle_km_total: number
  income: {
    hotel_income: number
    shop_income: number
    other_income: number
    total_income: number
    by_client: IncomeBucket[]
  }
  remarks: string
}

export interface VehicleLogInput {
  log_date: string
  vehicle_no: string
  driver?: string | null
  trips?: number
  start_km?: number | null
  end_km?: number | null
  fuel_liters?: number | null
  fuel_amount?: number | null
  note?: string | null
}
