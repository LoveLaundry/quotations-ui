import { attachResponseInterceptor } from './interceptors'
import { getActiveToken } from '../lib/auth-token'
import { installOfflineAdapter } from '../cache/offline-adapter'
import { createApiClient } from '../ll_web'

const billsApi = createApiClient(import.meta.env.VITE_BILLS_API_URL ?? '/api/bills', {
  getToken: getActiveToken,
  // Session expiry is handled inside attachResponseInterceptor.
  onUnauthorized: () => {},
  config: { timeout: 30000 },
})

attachResponseInterceptor(billsApi)
installOfflineAdapter(billsApi, 'bills')

export default billsApi
