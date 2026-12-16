/** Prefer the API's detail string over axios's generic status message. */
export function describeApiError(cause: unknown): string {
  const err = cause as {
    response?: { data?: { detail?: unknown }; status?: number }
    message?: string
  }
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (detail && typeof detail === 'object') return JSON.stringify(detail)
  if (err?.response?.status) return `Request failed with status ${err.response.status}`
  return err?.message || 'Unknown error'
}
