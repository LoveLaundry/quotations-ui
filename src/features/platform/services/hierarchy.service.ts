import authApi from '../../../api/auth-api'
import { quotationService } from '../../quotations/services/quotation.service'
import { laundryService } from './laundry.service'
import { hotelRegistry, shopRegistry } from './entity-registry.service'
import type { Quotation } from '../../../types/quotation'

export interface PlatformAdminNode {
  auth_id?: string
  user_name?: string
  role: string
  status: string
}

export interface HierarchyAssignedUser {
  auth_id?: string
  user_name?: string
  role?: string
  status?: string
}

export interface HierarchyHotel {
  id: string
  hotel_id: string
  name: string
  hotel_code?: string | null
  status: string
  location?: string | null
  address?: string | null
  contact_number?: string | null
  email?: string | null
  icon?: string | null
  subscription_plan?: string | null
  assigned_users: HierarchyAssignedUser[]
  linked_quotations: Quotation[]
  stats: {
    quotations_count: number
    users_count: number
  }
}

export interface HierarchyShop {
  id: string
  shop_id: string
  name: string
  shop_code?: string | null
  status: string
  location?: string | null
  address?: string | null
  contact_number?: string | null
  email?: string | null
  icon?: string | null
  assigned_users: HierarchyAssignedUser[]
  stats: {
    users_count: number
  }
}

export interface HierarchyUser {
  id: string
  auth_id: string
  user_name: string
  email?: string
  role_id: string
  status: string
  designation?: string
}

export interface HierarchyLaundry {
  id: string
  laundry_id: string
  name: string
  br_number?: string | null
  location?: string | null
  address?: string | null
  contact_number?: string | null
  email?: string | null
  status: string
  icon?: string | null
  logo_url?: string | null
  subscription_plan?: string | null
  plan_limits?: string | null
  hotels: HierarchyHotel[]
  shops: HierarchyShop[]
  assigned_users: HierarchyUser[]
  quotations: Quotation[]
  stats: {
    hotels_count: number
    shops_count: number
    users_count: number
    quotations_count: number
    linked_quotations_count: number
    unlinked_quotations_count: number
  }
}

export interface PlatformHierarchyData {
  platform_admin: PlatformAdminNode
  stats: {
    total_laundries: number
    active_laundries: number
    total_hotels: number
    total_shops: number
    total_users: number
    total_quotations: number
    linked_quotations: number
    unlinked_quotations: number
  }
  laundries: HierarchyLaundry[]
  unlinked_quotations: Quotation[]
}

async function getHierarchy(): Promise<PlatformHierarchyData> {
  try {
    const res = await authApi.get<PlatformHierarchyData>('/platform/hierarchy')
    if (res.data && res.data.laundries) {
      return res.data
    }
  } catch {
    // fallback client-side aggregation if needed
  }

  // Client-side fallback aggregation
  const [laundriesRes, hotelsRes, shopsRes, usersRes, quotations] = await Promise.all([
    laundryService.list({ limit: 100 }),
    hotelRegistry.list({ limit: 500 }),
    shopRegistry.list({ limit: 500 }),
    authApi.get<any[]>('/users').then((r) => r.data).catch(() => []),
    quotationService.getAllQuotations().catch(() => []),
  ])

  const laundries = laundriesRes.items || []
  const hotels = hotelsRes.items || []
  const shops = shopsRes.items || []
  const users = Array.isArray(usersRes) ? usersRes : []

  const hierarchyLaundries: HierarchyLaundry[] = laundries.map((l) => {
    const lid = l.laundry_id || 'lovelaundry'
    const lHotels = hotels
      .filter((h) => (h.associated_laundry_id || 'lovelaundry') === lid)
      .map((h) => {
        const hid = h.hotel_id || String(h.id)
        const hQuotes = quotations.filter((q) => q.hotel_id === hid)
        return {
          id: String(h.id || hid),
          hotel_id: hid,
          name: h.name,
          hotel_code: h.hotel_code || null,
          status: h.status || 'ACTIVE',
          location: h.location,
          address: h.address,
          contact_number: h.contact_number,
          email: h.email,
          icon: h.icon || '🏨',
          subscription_plan: h.subscription_plan,
          assigned_users: [],
          linked_quotations: hQuotes,
          stats: {
            quotations_count: hQuotes.length,
            users_count: 0,
          },
        }
      })

    const lShops = shops
      .filter((s) => (s.associated_laundry_id || 'lovelaundry') === lid)
      .map((s) => {
        const sid = s.shop_id || String(s.id)
        return {
          id: String(s.id || sid),
          shop_id: sid,
          name: s.name,
          shop_code: s.shop_code || null,
          status: s.status || 'ACTIVE',
          location: s.location,
          address: s.address,
          contact_number: s.contact_number,
          email: s.email,
          icon: s.icon || '🏪',
          assigned_users: [],
          stats: {
            users_count: 0,
          },
        }
      })

    const lUsers: HierarchyUser[] = users
      .filter((u) => {
        const mems = u.laundries || []
        return mems.some((m: any) => m.id === lid) || lid === 'lovelaundry'
      })
      .map((u) => ({
        id: String(u.id || u._id),
        auth_id: u.auth_id,
        user_name: u.user_name || u.auth_id,
        email: u.email,
        role_id: String(u.role_id || u.role || '').toUpperCase(),
        status: u.status || 'ACTIVE',
        designation: u.designation,
      }))

    const lQuotes = quotations.filter((q) => (q as any).laundry_id === lid || lid === 'lovelaundry')
    const linked = lQuotes.filter((q) => q.hotel_id)
    const unlinked = lQuotes.filter((q) => !q.hotel_id)

    return {
      id: String(l.id || lid),
      laundry_id: lid,
      name: l.name,
      br_number: l.br_number,
      location: l.location,
      address: l.address,
      contact_number: l.contact_number,
      email: l.email,
      status: l.status || 'ACTIVE',
      icon: l.icon || '🏭',
      logo_url: l.logo_url,
      subscription_plan: l.subscription_plan,
      plan_limits: l.plan_limits,
      hotels: lHotels,
      shops: lShops,
      assigned_users: lUsers,
      quotations: lQuotes,
      stats: {
        hotels_count: lHotels.length,
        shops_count: lShops.length,
        users_count: lUsers.length,
        quotations_count: lQuotes.length,
        linked_quotations_count: linked.length,
        unlinked_quotations_count: unlinked.length,
      },
    }
  })

  const unlinkedQuotations = quotations.filter((q) => !q.hotel_id)

  return {
    platform_admin: {
      user_name: 'Platform Administrator',
      role: 'PLATFORM_ADMIN',
      status: 'ACTIVE',
    },
    stats: {
      total_laundries: hierarchyLaundries.length,
      active_laundries: hierarchyLaundries.filter((l) => l.status === 'ACTIVE').length,
      total_hotels: hotels.length,
      total_shops: shops.length,
      total_users: users.length,
      total_quotations: quotations.length,
      linked_quotations: quotations.filter((q) => q.hotel_id).length,
      unlinked_quotations: unlinkedQuotations.length,
    },
    laundries: hierarchyLaundries,
    unlinked_quotations: unlinkedQuotations,
  }
}

export const hierarchyService = {
  getHierarchy,
  linkQuotationToHotel: quotationService.linkHotel,
}
