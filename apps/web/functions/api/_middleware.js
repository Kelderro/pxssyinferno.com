/**
 * Adds the security headers to every response of the /api/* functions.
 * Pages and assets get the same headers from public/_headers.
 */

import { SECURITY_HEADERS } from '../../server/security-headers.js'

export async function onRequest({ next }) {
  const response = await next()
  // The headers of a received response can be read-only, so change a copy.
  const secured = new Response(response.body, response)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) secured.headers.set(name, value)
  return secured
}
