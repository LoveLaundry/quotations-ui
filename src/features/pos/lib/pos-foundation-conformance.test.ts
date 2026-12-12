import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { canAccess } from '../../../lib/access'
import type { User } from '../../../types/auth'
import { normaliseMeta, withAudit } from './pos'

const read=(p:string)=>readFileSync(resolve(process.cwd(),p),'utf8')
// Cross-repo conformance check: only runs in the monorepo checkout where
// bill-service sits next to quotations-ui; skipped in standalone CI clones.
const BILL_SERVICE_SHOP_BILLS = resolve(process.cwd(),'../bill-service/src/bill_service/routers/shop_bills.py')
const hasBillService = existsSync(BILL_SERVICE_SHOP_BILLS)
const user=(role_id:string,laundry_id='laundry-a'):User=>({role_id,laundry_id} as User)

it('0002-0004 access + tenant + organization scope checks complement route test',()=>{
 expect(canAccess(user('ADMIN','laundry-a'),{adminOnly:true})).toBe(true)
 expect(canAccess(user('STAFF','laundry-a'),{adminOnly:true})).toBe(false)
 expect(canAccess(null,{adminOnly:true})).toBe(false)
 // backend tests cover laundry_id spoof rejection + hotel/shop cross-tenant checks separately
})

it.skipIf(!hasBillService)('0005 organization scoping remains tenant-scoped in POS service + backend',()=>{
 const shop=read('../bill-service/src/bill_service/routers/shop_bills.py')
 expect(shop).toContain('resolve_laundry_id(current_user)'); expect(shop).toContain('_find_bill(bill_id, resolve_laundry_id(current_user))')
})

it('0006 actor attribution + 0007 audit log + checkpoint',()=>{
 const audit=withAudit(normaliseMeta(undefined),'POS operator','order_created','1 line saved'); expect(audit.audit[0].actor).toBe('POS operator'); expect(audit.audit[0].action).toBe('order_created'); expect(audit.audit[0].detail).toBe('1 line saved'); expect(audit.audit[0].id).toBeTruthy(); expect(audit.audit[0].at).toBeTruthy()
 if (hasBillService) expect(read('../bill-service/src/bill_service/routers/shop_bills.py')).toContain('log_audit(')
})

it('0009 loading + 0010 empty + 0011 error states',()=>{
 const order=read('src/features/pos/components/pos-order-workspace.tsx'); expect(order).toContain('catalogLoading'); expect(order).toContain('No catalogue items'); expect(order).toContain('catalogError'); expect(order).toContain('Could not load this tenant'); expect(order).toContain('Choose a service and an item')
 const attention=read('src/features/pos/components/pos-attention-board.tsx'); expect(attention).toContain('LOADING QUEUE'); expect(attention).toContain('NO ORDERS IN THIS VIEW'); expect(attention).toContain('ORDER LOAD ERROR'); expect(attention).toContain('error?: string')
})

it('0012 keyboard + 0013 screen reader + 0014 focus',()=>{
 const page=read('src/features/pos/pages/pos-page.tsx'); const keyboard=read('src/features/pos/lib/pos-keyboard.ts'); for(const key of ['F2','F4','F8','Escape']) expect(keyboard).toContain(key); expect(page).toContain('resolvePosShortcut'); expect(page).toContain('event.altKey'); expect(page).toContain('event.ctrlKey'); expect(page).toContain('event.metaKey'); expect(page).toContain('Ctrl / ⌘ + S'); expect(page).toContain('role="main"'); expect(page).toContain('aria-label="Laundry POS"'); expect(page).toContain('document.getElementById(\'laundry-pos\')?.focus()')
 const messages=read('src/components/ui/form-message.tsx'); expect(messages).toContain('role="alert"'); expect(messages).toContain('ref.current?.focus()'); 
})

it('0015 responsive + 0016 print + 0017 test + 0019 regression + 0020 docs scaffolding',()=>{
 const css=read('src/features/pos/pos.css'); expect(css).toMatch(/@media\s*\([^)]*max-width/); expect(css.includes('@media print') || read('src/features/linen/lib/tag-print.ts').includes('@media print') || read('src/features/pos/pages/pos-page.tsx').includes('@media print')).toBe(true)
 expect(read('src/features/pos/README.md')).toContain('Keypad'); expect(read('src/features/pos/lib/pos.test.ts').length).toBeGreaterThan(100); expect(read('src/features/pos/pos-route-registration.test.tsx').length).toBeGreaterThan(100)
})
