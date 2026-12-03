import { useNavigate } from 'react-router-dom'
import { Building2, UserRound } from 'lucide-react'
import { Logo } from '../../../components/brand/logo'
import { BeyondCredit } from '../../../components/brand/beyond-credit'
import { useAuth } from '../../../context/AuthContext'
import { useDocumentTitle } from '../../feature-pack/hooks'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogBody, DialogClose } from '../../../components/ui/dialog'
import { Button } from '../../../components/ui/button'

export default function AboutPage() {
 const { user } = useAuth()
 const navigate = useNavigate()
 useDocumentTitle('About')
 const returnTo = user ? '/' : '/login'
 const returnLabel = user ? 'Back to workspace' : 'Sign in'

 return (
  <Dialog
   open
   onOpenChange={(open) => {
    if (!open) navigate(returnTo)
   }}
  >
   <DialogContent size="lg" className="max-h-[85dvh]">
    <DialogHeader>
     <div className="flex items-center gap-3">
      <Logo size="md" tagline="About LoveLaundry" />
     </div>
     <DialogTitle>About this system</DialogTitle>
    </DialogHeader>

    <DialogBody id="main-content" className="grid gap-5">
     <section className="rounded-xl border border-[var(--border)] p-6 sm:p-8">
      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">LoveLaundry Operations</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
       A workspace for laundry teams to manage quotations, linen activity, billing and day-to-day operations.
      </p>
     </section>

     <section className="rounded-xl border border-[var(--border)] p-6 sm:p-8">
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

     <section className="rounded-xl border border-[var(--border)] p-6 sm:p-8">
      <div className="flex items-center gap-2">
       <UserRound size={18} className="text-[var(--brand-text)]" aria-hidden />
       <h2 className="text-lg font-semibold">About the creator</h2>
      </div>
      <p className="mt-4 text-base font-semibold text-[var(--text-primary)]">
       T.D. Rasindu Dulshan Siriwardhana
      </p>
      <p className="mt-1 text-sm text-[var(--text-muted)]">Developer and Systems Architect</p>
     </section>

     <div className="border-t border-[var(--border)] pt-4 text-xs text-[var(--text-faint)]">
      LoveLaundry · Operations system
     </div>
    </DialogBody>

    <div className="mt-2 flex justify-end">
     <DialogClose asChild>
      <Button variant="secondary">{returnLabel}</Button>
     </DialogClose>
    </div>
   </DialogContent>
  </Dialog>
 )
}
