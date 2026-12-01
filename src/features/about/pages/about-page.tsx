import { Link } from 'react-router-dom'
import { ArrowLeft, Building2, UserRound } from 'lucide-react'
import { Logo } from '../../../components/brand/logo'
import { BeyondCredit } from '../../../components/brand/beyond-credit'
import { useAuth } from '../../../context/AuthContext'
import { useDocumentTitle } from '../../feature-pack/hooks'

export default function AboutPage() {
 const { user } = useAuth()
 useDocumentTitle('About')
 const returnTo = user ? '/' : '/login'
 const returnLabel = user ? 'Back to workspace' : 'Sign in'

 return (
  <div className="about-page min-h-dvh bg-[var(--bg)] text-[var(--text-primary)]">
   <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
    <Logo size="md" tagline="About LoveLaundry" />
    <Link
     to={returnTo}
     className="inline-flex shrink-0 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
    >
     <ArrowLeft size={15} aria-hidden />
     {returnLabel}
    </Link>
   </header>

   <main id="main-content" className="mx-auto grid w-full max-w-5xl gap-5 px-4 pb-10 sm:px-6">
    <section className="page-header-glass rounded-xl border border-[var(--border)] p-6 sm:p-8">
     <p className="text-xs font-semibold tracking-[0.12em] text-[var(--brand-text)] uppercase">About this system</p>
     <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">LoveLaundry Operations</h1>
     <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
      A workspace for laundry teams to manage quotations, linen activity, billing and day-to-day operations.
     </p>
    </section>

    <section className="glass-card rounded-xl border border-[var(--border)] p-6 sm:p-8">
     <div className="flex items-center gap-2">
      <Building2 size={18} className="text-[var(--brand-text)]" aria-hidden />
      <h2 className="text-lg font-semibold">About BEYOND Software Creation</h2>
     </div>
     <div className="mt-5">
      <BeyondCredit size="large" />
     </div>
     <p className="mt-4 max-w-3xl text-sm leading-6 text-[var(--text-muted)]">
      BEYOND Software Creation builds software and digital systems, including the LoveLaundry operations platform.
     </p>
    </section>

    <section className="glass-card rounded-xl border border-[var(--border)] p-6 sm:p-8">
     <div className="flex items-center gap-2">
      <UserRound size={18} className="text-[var(--brand-text)]" aria-hidden />
      <h2 className="text-lg font-semibold">About the creator</h2>
     </div>
     <p className="mt-4 text-base font-semibold text-[var(--text-primary)]">
      T.D. Rasindu Dulshan Siriwardhana
     </p>
     <p className="mt-1 text-sm text-[var(--text-muted)]">Developer and Systems Architect</p>
    </section>
   </main>

   <footer className="border-t border-[var(--border)] px-4 py-4 sm:px-6">
    <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
     <span className="text-xs text-[var(--text-faint)]">LoveLaundry · Operations system</span>
     <BeyondCredit />
    </div>
   </footer>
  </div>
 )
}
