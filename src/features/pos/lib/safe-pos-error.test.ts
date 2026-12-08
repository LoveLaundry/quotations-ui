import { expect, it } from 'vitest'
import { safePosError } from './safe-pos-error'

it('returns safe operator errors', () => {
 expect(safePosError(new Error('Invalid quantity'), 'failed')).toBe('Invalid quantity')
 expect(safePosError(new Error('Customer already exists'), 'failed')).toBe('Customer already exists')
})

it('blocks secrets, connection strings, credentials, tokens, keys, stack traces', () => {
 const fallback = 'Could not save.'
 for (const message of [
   'mongodb://user:password@host/db',
   'mongodb+srv://user:password@cluster/db',
   'mysql://root:secret@localhost/db',
   'postgresql://user:password@localhost/db',
   'password=hunter2',
   'access token expired',
   'api_key leaked',
   'Authorization: Bearer abc',
   'secret key output',
   'Error at x\n    at foo (bar.js:1:1)',
   'stack trace',
 ]) expect(safePosError(new Error(message), fallback)).toBe(fallback)
})

it('truncates safe long errors + handles empty/non-error', () => {
 expect(safePosError(new Error('x'.repeat(300)), 'f').length).toBe(240)
 expect(safePosError('', 'f')).toBe('f')
 expect(safePosError(null, 'f')).toBe('f')
})
