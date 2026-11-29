import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { listAllHotels } from '../lib/hotel-registry'
import { entityId, type RegistryEntity } from '../features/platform/services/entity-registry.service'
import { useGatePasses } from '../features/quotations/hooks/useGatePasses'
import { useDeliveries } from '../features/quotations/hooks/useDeliveries'
import { useBills } from '../features/quotations/hooks/useBills'
import { useQuotations } from '../features/quotations/hooks/useQuotations'

/**
 * Hotel-first workspace.
 *
 * Laundry records (gate passes, deliveries, bills) carry a `client_name`
 * (no dedicated hotel field). This context exposes the distinct set of
 * clients so the top bar can scope every operations page to one hotel while
 * persisting the choice per user. "All Hotels" ("") is admin-only.
 */
interface HotelContextValue {
    hotels: string[]
    selectedHotel: string
    /** Stable registry id for the selected hotel, when it is a registered one. */
    selectedHotelId?: string
    setSelectedHotel: (name: string) => void
    isAdmin: boolean
    showAllHotels: boolean
}

const HotelContext = createContext<HotelContextValue | null>(null)

/**
 * Data-owning half of the provider. Mounted only for signed-in users so the
 * gate-pass / delivery / bill / quotation lists are never fetched on the login
 * or guest screens (those requests are protected and just fail with CORS/401).
 */
function HotelDataProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth()
    const _role = user?.role_id?.toUpperCase()
    const isAdmin = _role === 'ADMIN' || _role === 'PLATFORM_ADMIN'

    const storageKey = useMemo(() => `ll_hotel_${user?.id ?? ''}`, [user?.id])

    const [selectedHotel, setSelectedHotelState] = useState<string>(() => {
        try {
            return localStorage.getItem(storageKey) ?? ''
        } catch {
            return ''
        }
    })

    // Whether the user ever picked a scope explicitly. Staff with no stored
    // choice start scoped to their first hotel; an explicit '' (Select All)
    // is honoured for every role.
    const choiceWasStored = useRef<{ key: string; value: boolean } | null>(null)
    if (choiceWasStored.current?.key !== storageKey) {
        try {
            choiceWasStored.current = {
                key: storageKey,
                value: localStorage.getItem(storageKey) !== null,
            }
        } catch {
            choiceWasStored.current = { key: storageKey, value: false }
        }
    }

    const { data: gatePasses = [] } = useGatePasses()
    const { data: deliveries = [] } = useDeliveries()
    const { data: billsResp } = useBills({ limit: 1000 })
    const { data: quotations = [] } = useQuotations()

    // The workspace scope is hotel-first. Start from the authoritative hotels
    // list so quotations always resolve to a registered hotel, then keep any
    // legacy client names still present on older operational records.
    const [registryHotels, setRegistryHotels] = useState<RegistryEntity[]>([])
    useEffect(() => {
        let active = true
        listAllHotels()
            .then(records => {
                if (active) setRegistryHotels(records.filter(hotel => hotel.name))
            })
            .catch(() => {
                if (active) setRegistryHotels([])
            })
        return () => { active = false }
    }, [])

    const hotels = useMemo(() => {
        const set = new Set<string>(registryHotels.map(hotel => hotel.name))
        gatePasses.forEach(g => { if (g.client_name) set.add(g.client_name) })
        deliveries.forEach(d => { if (d.client_name) set.add(d.client_name) })
        ;(billsResp?.items ?? []).forEach(b => { if (b.client_name) set.add(b.client_name) })
        quotations.forEach(q => { if (q.client_name) set.add(q.client_name) })
        return Array.from(set).sort((a, b) => a.localeCompare(b))
    }, [registryHotels, gatePasses, deliveries, billsResp, quotations])

    const setSelectedHotel = useCallback((name: string) => {
        if (choiceWasStored.current) choiceWasStored.current.value = true
        setSelectedHotelState(name)
        try {
            localStorage.setItem(storageKey, name)
        } catch {
            // Ignore storage failures (private mode etc.) — selection just won't persist.
        }
    }, [storageKey])

    // Keep the stored choice valid. '' (Select All) is a deliberate scope for
    // every role; only a stale hotel name gets repaired. Staff with no stored
    // choice start on their first hotel instead of the aggregate view.
    const storedChoice = choiceWasStored.current?.value ?? false
    useEffect(() => {
        if (hotels.length === 0) return
        if (selectedHotel && !hotels.includes(selectedHotel)) {
            setSelectedHotelState(isAdmin ? '' : (hotels[0] ?? ''))
            return
        }
        if (selectedHotel === '' && !storedChoice && !isAdmin && hotels[0]) {
            setSelectedHotelState(hotels[0])
        }
    }, [hotels, selectedHotel, isAdmin, storedChoice])

    const selectedHotelId = useMemo(() => {
        if (!selectedHotel) return undefined
        const match = registryHotels.find(hotel => hotel.name === selectedHotel)
        return match ? entityId(match) : undefined
    }, [registryHotels, selectedHotel])

    const value = useMemo(
        () => ({
            hotels,
            selectedHotel,
            selectedHotelId,
            setSelectedHotel,
            isAdmin,
            showAllHotels: isAdmin && selectedHotel === '',
        }),
        [hotels, selectedHotel, selectedHotelId, setSelectedHotel, isAdmin],
    )

    return <HotelContext.Provider value={value}>{children}</HotelContext.Provider>
}

const EMPTY_HOTEL_SCOPE: HotelContextValue = {
    hotels: [],
    selectedHotel: '',
    selectedHotelId: undefined,
    setSelectedHotel: () => {},
    isAdmin: false,
    showAllHotels: false,
}

/**
 * Public entry point. An unauthenticated visitor gets an inert scope instead
 * of a data-fetching provider — the login page must not call protected APIs.
 */
export function HotelProvider({ children }: { children: ReactNode }) {
    const { isAuthenticated } = useAuth()
    return isAuthenticated
        ? <HotelDataProvider>{children}</HotelDataProvider>
        : <HotelContext.Provider value={EMPTY_HOTEL_SCOPE}>{children}</HotelContext.Provider>
}

export function useHotel() {
    const ctx = useContext(HotelContext)
    if (!ctx) throw new Error('useHotel must be used within HotelProvider')
    return ctx
}

/** Convenience for list pages: active hotel filter (undefined = all) + whether the All Hotels admin view is active. */
export function useHotelScope() {
    const { selectedHotel, selectedHotelId, isAdmin, showAllHotels } = useHotel()
    return {
        hotel: selectedHotel || undefined,
        hotelId: selectedHotelId,
        isAdmin,
        showAllHotels,
        /** True whenever the scope covers every hotel, for any role. */
        isAllScope: selectedHotel === '',
    }
}