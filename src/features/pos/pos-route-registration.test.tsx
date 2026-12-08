import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

it('registers /pos with Laundry POS', () => {
 const routes = readFileSync(resolve(process.cwd(), 'src/routes/index.tsx'), 'utf8')
 const meta = readFileSync(resolve(process.cwd(), 'src/config/route-meta.ts'), 'utf8')
 expect(routes).toContain("const PosPage = lazy(() => import('../features/pos/pages/pos-page'))")
 expect(routes).toContain("{ path: 'pos', element: <PosPage /> }")
 expect(meta).toContain("{ path: '/pos', title: 'Laundry POS'")
 expect(routes).toContain('element: <ManagerRoute />')
})
