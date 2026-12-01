import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { ENTITY_ONLY_ROLES, isPlatformAdmin, roleOf } from '../../lib/access'

export function ProtectedRoute() {
    const { isAuthenticated, user, support } = useAuth()
    const location = useLocation()

    if (!isAuthenticated) {
        return <Navigate to="/login" replace state={{ from: location.pathname }} />
    }

    // Entity-only hotel/shop accounts must not enter the laundry staff app unless
    // they have an explicit ACTIVE laundry membership (multi-org assignment).
    const role = roleOf(user)
    const hasActiveLaundry = Boolean(String(user?.laundry_id || '').trim()) || (Array.isArray(user?.laundries) && user!.laundries!.some((e) => String(e?.status || '').toUpperCase() === 'ACTIVE'))
    const isEntitySupport = Boolean(support && support.kind !== 'laundry')
    if (ENTITY_ONLY_ROLES.has(role) && !isPlatformAdmin(user) && !isEntitySupport && !hasActiveLaundry) {
        return <Navigate to="/login" replace />
    }

    return <Outlet />
}
