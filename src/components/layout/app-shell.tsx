import { Suspense, useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Sidebar } from './sidebar'
import { TopBar } from './top-bar'
import { CommandSearch } from '../ui/command-search'
import { OfflineSyncBar } from '../ui/offline-sync-bar'
import { SyncFab } from '../../features/sync/components/global-sync-panel'
import { PageLoader } from '../ui/loader'
import { useScrollReveal } from '../ui/use-scroll-reveal'
import { supportSessionLabel, useAuth } from '../../context/AuthContext'
import { entitySupportPath } from '../../lib/access'
import { PLATFORM_LANDING, PLATFORM_PATHS, isPlatformOnly } from '../../lib/session-scope'
import { ROUTES, routeMeta } from '../../config/route-meta'
import {
  FeatureRouteBridge, SessionWarningBanner, useFeatures, usePersistentState, useSessionWarning,
} from '../../features/feature-pack'

const pageTitles: Record<string, string> = {
  '/': 'Daily Operations',
  '/today': 'Daily Operations',
  '/dashboard': 'Dashboard',
  '/business-dashboard': 'Business Intelligence',
  '/quotations': 'Quotations',
  '/quotations/new': 'New Quotation',
  '/categories': 'Categories',
  '/settings': 'Settings',
  '/profile': 'My Profile',
  '/bills': 'Bills',
  '/bills/new': 'Create Bill',
  '/income': 'Income',
  '/ledger': 'Ledger',
  '/statements': 'Client Statement',
  '/invoices': 'Invoices',
  '/invoices/new': 'New Consolidated Invoice',
  '/gate-passes': 'Gate Passes',
  '/gate-passes/new': 'New Gate Pass',
  '/deliveries': 'Deliveries',
  '/dispatch': 'Dispatch',
  '/returns': 'Returns',
  '/returns/new': 'Record Return',
  '/customers': 'Customers',
  '/deliveries/new': 'New Delivery',
  '/reports': 'Reports',
  '/users': 'Users',
  '/laundries': 'Laundries',
  '/database-sync': 'Database Sync',
  '/live-chat': 'Live Chat',
  '/notifications': 'Notifications',
  '/workers': 'Staff Management',
  '/workers/daily-tasks': 'Daily Tasks',
  '/shop-bills': 'Shop Bills',
  '/shop-bills/dashboard': 'Shop Bills Dashboard',
  '/shop-bills/new': 'Create Shop Bill',
  '/legacy-invoice': 'Legacy Invoice',
  '/linen': 'Linen Dashboard',
  '/linen/inventory': 'Linen Inventory',
  '/linen/scanner': 'Scan Linen',
  '/linen/bulk-scan': 'Bulk Scan',
  '/linen/tags': 'Tag Generator',
  '/linen/gate-pass': 'Gate Pass (Camelot)',
  '/linen/gate-pass/linen': 'Camelot Linen Receipt',
  '/linen/gate-pass/uniform': 'Camelot Uniform Receipt',
  '/management': 'Management Dashboard',
  '/management/transactions': 'All Transactions',
  '/management/historical-entry': 'Historical Data Entry',
  '/management/import': 'Import Historical Data',
  '/management/customers': 'Manage Customers',
  '/management/items': 'Items & Categories',
  '/management/expenses': 'Expense Management',
  '/management/employees': 'Employees & Salaries',
  '/management/salary-slip': 'Generate Salary Slip',
  '/management/salary-history': 'Salary History',
  '/management/advances': 'Salary Advances',
  '/management/holidays': 'Holiday Calendar',
  '/management/extra-work': 'Extra Work Records',
  '/management/attendance': 'Attendance Entry',
  '/management/attendance-log': 'Log Attendance — All Staff',
  '/management/company-settings': 'Company Settings',
  '/management/payments': 'Payments',
  '/management/reports': 'Management Reports',
  '/ai-insights': 'AI Insights',
  '/reports-backup': 'Reports & Backup',
  '/hotel-linen-flow': 'Hotel Linen Flow',
}

function getPageTitle(pathname: string): string {
  // The registry owns page titles — a new page gets a correct top-bar label
  // without another hard-coded map to forget.
  const registered = ROUTES.find((r) => r.path === pathname)?.title
  if (registered) return registered
  if (pathname.match(/^\/quotations\/[^/]+\/edit$/)) return 'Edit Quotation'
  if (pathname.match(/^\/quotations\/[^/]+$/)) return 'Quotation Details'
  if (pathname.match(/^\/bills\/[^/]+$/)) return 'Bill Details'
  if (pathname.match(/^\/gate-passes\/[^/]+$/)) return 'Gate Pass Details'
  if (pathname.match(/^\/deliveries\/[^/]+$/)) return 'Delivery Details'
  if (pathname.match(/^\/returns\/[^/]+$/)) return 'Return Details'
  if (pathname === '/linen/gate-pass') return 'Gate Pass (Camelot)'
  if (pathname === '/linen/gate-pass/linen') return 'Camelot Linen Receipt'
  if (pathname === '/linen/gate-pass/uniform') return 'Camelot Uniform Receipt'
  if (pathname.match(/^\/linen\/[^/]+$/)) return 'Linen Profile'
  if (pathname.match(/^\/shop-bills\/[^/]+$/)) return 'Shop Bill Details'
  if (pathname.startsWith('/support/hotels/')) return 'Hotel Support'
  if (pathname.startsWith('/support/shops/')) return 'Shop Support'
  return pageTitles[pathname] ?? 'Workspace'
}

export function AppShell() {
  const [collapsed, setCollapsed] = usePersistentState('feature-sidebar-collapsed', false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { commandOpen, setCommandOpen } = useFeatures()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, support, token, logout, exitSupport } = useAuth()
  const session = useSessionWarning(token)
  const title = getPageTitle(location.pathname)
  const fullScreen = routeMeta(location.pathname)?.fullScreen ?? false
  useScrollReveal()

  // Session expiry is handled centrally by AuthProvider (it listens for the
  // API layer's expiry event), so even a 401 that arrives before this shell's
  // effects run cannot leave a half-signed-in state. ProtectedRoute then
  // redirects to /login as soon as isAuthenticated flips to false.

  // A new route should start at the top. Without this, a scrolled list keeps its
  // scroll offset and the next page appears to open halfway down.
  useEffect(() => {
    // `html` opts into smooth scrolling for in-page anchors; a route change must
    // still land at the top instantly, not animate from the previous page.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [location.pathname])

  // The collapsed rail is a desktop-only affordance; reset it when the viewport
  // shrinks so the mobile drawer is never hidden behind a stale collapsed state.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => {
      if (!mq.matches) setCollapsed(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const platformOnly = isPlatformOnly(user, support)
  const activeSupportPath = entitySupportPath(support)

  // Keep platform-only sessions out of tenant screens. Rendering them would
  // mount their data hooks (quotations, bills, customers) and 403 on load.
  // An entity support session is narrower still: it may only render its own
  // entity page, never a laundry registry or a tenant operations screen.
  let redirectTo: string | null = null
  if (platformOnly) {
    const allowed = activeSupportPath
      ? location.pathname === activeSupportPath || location.pathname.startsWith(activeSupportPath + '/')
      : PLATFORM_PATHS.some(
          (path) => location.pathname === path || location.pathname.startsWith(path + '/'),
        )
    if (!allowed) redirectTo = activeSupportPath ?? PLATFORM_LANDING
  }

  return (
    <>
      <FeatureRouteBridge title={title} />
      {redirectTo ? (
        <Navigate to={redirectTo} replace />
      ) : (
        <div className="app-shell-canvas min-h-dvh bg-[var(--bg)]">
          {/* A checkout terminal owns the viewport. Hiding the administrative
              furniture keeps the operator in the order, not in page chrome. */}
          {!fullScreen ? (
            <>
              {/* Ambient brand geometry sits behind the shell. It is decorative only
                  and disappears entirely for print and reduced-motion sessions. */}
              <div aria-hidden className="app-ambient">
                <span className="app-ambient-orb app-ambient-orb-a" />
                <span className="app-ambient-orb app-ambient-orb-b" />
                <span className="app-ambient-grid" />
              </div>

              <Sidebar
                collapsed={collapsed}
                onToggle={() => setCollapsed((c) => !c)}
                mobileOpen={mobileOpen}
                onMobileClose={() => setMobileOpen(false)}
              />

              <TopBar
                title={title}
                sidebarCollapsed={collapsed}
                mobileMenuOpen={mobileOpen}
                onMobileMenuToggle={() => setMobileOpen((v) => !v)}
                onOpenSearch={() => setCommandOpen(true)}
                platformOnly={platformOnly}
              />

              <CommandSearch open={commandOpen} onClose={() => setCommandOpen(false)} />

              {/* Offline caching and hotel sync belong to a single laundry's data. A
                  platform operator has no tenant scope, so these floated over every
                  registry screen with nothing meaningful to say. */}
              {!platformOnly && <OfflineSyncBar />}
              {!platformOnly && <SyncFab />}

              {/* Platform support entry: unmissable, always one tap from exit. */}
              {support && (
                <div
                  role="status"
                  data-print-hide
                  className="no-print fixed inset-x-0 top-0 z-50 flex h-9 items-center justify-center gap-x-3 gap-2 overflow-hidden bg-[var(--danger)] px-4 text-[12px] font-semibold whitespace-nowrap text-[var(--danger-contrast,white)] shadow-md"
                >
                  <span className="min-w-0 truncate">
                    {support.kind === 'laundry' ? 'Support session in' : 'Support session for'} {supportSessionLabel(support)} — audited.
                  </span>
                  <button
                    type="button"
                    onClick={exitSupport}
                    aria-label="Exit support session"
                    className="shrink-0 cursor-pointer rounded bg-[color-mix(in_srgb,var(--danger-contrast,white)_88%,transparent)] px-2.5 py-1 text-[12px] font-bold text-[var(--danger)] transition-colors hover:bg-[var(--danger-contrast,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                  >
                    Exit support
                  </button>
                </div>
              )}
            </>
          ) : null}

          <main
            id="main-content"
            aria-label="Page content"
            tabIndex={-1}
            className={fullScreen
              ? 'pos-app-main'
              : `relative z-10 min-h-dvh transition-[padding-left] duration-300 ease-out ${
                collapsed ? 'lg:pl-[60px]' : 'lg:pl-[236px]'
              } ${support ? 'pt-22' : 'pt-13'}`}
          >
            {fullScreen ? (
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            ) : (
              /* One responsive measure for every route: 12px gutters on the
                 smallest phone, a calm 1480px cap on wide displays. */
              <div className="app-canvas mx-auto w-full min-w-0 max-w-[1480px] px-3 py-4 sm:px-5 sm:py-5 lg:px-7 lg:py-6">
                <Suspense fallback={<PageLoader />}>
                  {/* Keyed by route so each page arrival plays the enter motion once. */}
                  <div key={location.pathname} className="route-enter">
                    <Outlet />
                  </div>
                </Suspense>
              </div>
            )}
          </main>
        </div>
      )}
      <SessionWarningBanner
        remaining={session.remaining}
        onSignOut={() => { logout(); navigate('/login', { replace: true }) }}
        onDismiss={() => undefined}
      />
    </>
  )
}
