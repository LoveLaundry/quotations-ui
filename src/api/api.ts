import { attachResponseInterceptor } from './interceptors'
import { getActiveToken } from '../lib/auth-token'
import { installOfflineAdapter } from '../cache/offline-adapter'
import { createApiClient } from '../ll_web'

// Session expiry is handled inside attachResponseInterceptor, which knows how
// to distinguish a rejected login from a genuinely expired token — the shared
// client's onUnauthorized stays a no-op here.
const api = createApiClient(import.meta.env.VITE_API_URL ?? '/api', {
  getToken: getActiveToken,
  onUnauthorized: () => {},
  config: { timeout: 10000 },
})

attachResponseInterceptor(api)
installOfflineAdapter(api, 'quotation')

export default api
