import { attachResponseInterceptor } from './interceptors'
import { getActiveToken } from '../lib/auth-token'
import { installOfflineAdapter } from '../cache/offline-adapter'
import { createApiClient } from '../ll_web'

function normalizeBaseUrl(url: string): string {
  // Vercel redirects http -> https; preflight requests cannot follow
  // redirects, so force https for any non-local host.
  if (url.startsWith('http://') && !url.includes('localhost') && !url.includes('127.0.0.1')) {
    return url.replace('http://', 'https://')
  }
  return url
}

const workersApi = createApiClient(
  normalizeBaseUrl(import.meta.env.VITE_WORKERS_API_URL ?? '/api/workers'),
  {
    getToken: getActiveToken,
    // Session expiry is handled inside attachResponseInterceptor.
    onUnauthorized: () => {},
    config: { timeout: 10000 },
  },
)

attachResponseInterceptor(workersApi)
installOfflineAdapter(workersApi, 'workers')

export default workersApi
