import { getActiveToken } from '../lib/auth-token'
import { attachResponseInterceptor } from './interceptors'
import { createApiClient } from '../ll_web'

const authApi = createApiClient(
  // Set VITE_USER_API_URL in the deployment environment. The relative value is
  // only a same-origin path for local proxies — no service host is hardcoded.
  import.meta.env.VITE_USER_API_URL ?? '/api/user',
  {
    getToken: getActiveToken,
    // Session expiry is handled inside attachResponseInterceptor.
    onUnauthorized: () => {},
    config: { timeout: 10000 },
  },
)

attachResponseInterceptor(authApi)

export default authApi
