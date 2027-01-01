import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS module
import { onRequest } from '../../functions/api/_middleware.js'
// @ts-expect-error plain JS module
import { SECURITY_HEADERS } from '../../server/security-headers.js'

/** Headers of the `/*` block in public/_headers. */
function headersFile() {
  const file = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
  const block = file.split(/^\/\*$/m)[1].split(/^\S/m)[0]
  return Object.fromEntries(
    block
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => {
        const separator = line.indexOf(':')
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()]
      }),
  )
}

describe('security headers of the API functions', () => {
  it('are the same as in public/_headers', () => {
    expect(Object.keys(SECURITY_HEADERS).length).toBeGreaterThan(0)
    expect(SECURITY_HEADERS).toEqual(headersFile())
  })

  it('are added without changing the response itself', async () => {
    const original = new Response('{"error":"No"}', {
      status: 400,
      headers: { 'content-type': 'application/json' },
    })
    const response = await onRequest({ next: async () => original })

    expect(response.status).toBe(400)
    expect(response.headers.get('content-type')).toBe('application/json')
    expect(await response.text()).toBe('{"error":"No"}')
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(response.headers.get(name)).toBe(value)
    }
  })

  it('are added to a response with read-only headers', async () => {
    const response = await onRequest({
      next: async () => Response.redirect('https://example.com/', 303),
    })

    expect(response.status).toBe(303)
    expect(response.headers.get('X-Frame-Options')).toBe('DENY')
  })
})
