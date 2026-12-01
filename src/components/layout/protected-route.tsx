import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { isPlatformAdmin } from '../../lib/access'

export function ProtectedRoute() {
 const { isAuthenticated, user, support } = useAuth()
 const location = useLocation()

 if (!isAuthenticated) {
 return <Navigate to="/login" replace state={{ from: location.pathname }} />
 }

 // This app is the laundry/platform staff workspace. Accounts without an
 // ACTIVE laundry membership (and not platform admins/entity support) must not
 // enter, including hotel/shop organisation users.
 const hasActiveLaundry = Boolean(String(user?.laundry_id || '').trim()) || (Array.isArray(user?.laundries) && user!.laundries!.some((e) => String(e?.status || '').toUpperCase() === 'ACTIVE'))
 const isEntitySupport = Boolean(support && support.kind !== 'laundry')
 if (!isPlatformAdmin(user) && !isEntitySupport && !hasActiveLaundry) {
 return <Navigate to="/login" replace />
 }

 return <Outlet />
}
