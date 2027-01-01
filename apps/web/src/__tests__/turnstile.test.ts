import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
// @ts-expect-error -- plain JS modules, no type declarations
import { verifyTurnstile, SITEVERIFY_URL } from '../../server/turnstile.js'
// @ts-expect-error -- plain JS Pages Function, no type declarations
import { onRequestPost as contact } from '../../functions/api/contact.js'
// @ts-expect-error -- plain JS Pages Function, no type declarations
import { onRequestPost as customRequest } from '../../functions/api/custom-request.js'

const baseEnv = {
  RESEND_API_KEY: 're_test',
  CONTACT_TO_EMAIL: 'to@example.com',
  CONTACT_FROM_EMAIL: 'from@example.com',
}
const env = { ...baseEnv, TURNSTILE_SECRET_KEY: 'secret_test' }

let siteverify: { success: boolean } | 'down' = { success: true }
let siteverifyBody: FormData | null = null
let emailsSent = 0

beforeEach(() => {
  siteverify = { success: true }
  siteverifyBody = null
  emailsSent = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === SITEVERIFY_URL) {
        siteverifyBody = init?.body as FormData
        if (siteverify === 'down') throw new Error('network')
        return new Response(JSON.stringify(siteverify))
      }
      if (url === 'https://api.resend.com/emails') {
        emailsSent++
        return new Response('{}')
      }
      throw new Error('Unexpected fetch ' + url)
    }),
  )
})

afterEach(() => vi.unstubAllGlobals())

function post(
  handler: Function,
  body: unknown,
  envOverride: Record<string, string | undefined> = env,
) {
  const request = new Request('https://example.test/api/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
    body: JSON.stringify(body),
  })
  return handler({ request, env: envOverride }) as Promise<Response>
}

const contactBody = {
  name: 'Jane',
  email: 'jane@example.com',
  message: 'Hello there, a jacket please.',
}
const requestBody = { name: 'Jane', email: 'jane@example.com', productTitle: 'Vest', options: [] }

describe('verifyTurnstile', () => {
  it('skips the check while TURNSTILE_SECRET_KEY is not set', async () => {
    expect(await verifyTurnstile(baseEnv, undefined)).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends secret, token and visitor IP to siteverify and accepts success', async () => {
    expect(await verifyTurnstile(env, 'tok', '203.0.113.7')).toBe(true)
    expect(siteverifyBody?.get('secret')).toBe('secret_test')
    expect(siteverifyBody?.get('response')).toBe('tok')
    expect(siteverifyBody?.get('remoteip')).toBe('203.0.113.7')
  })

  it('rejects a missing or absurdly long token without calling Cloudflare', async () => {
    expect(await verifyTurnstile(env, '')).toBe(false)
    expect(await verifyTurnstile(env, 'x'.repeat(3000))).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects a token Cloudflare says is invalid', async () => {
    siteverify = { success: false }
    expect(await verifyTurnstile(env, 'tok')).toBe(false)
  })

  it('fails closed when siteverify is unreachable', async () => {
    siteverify = 'down'
    expect(await verifyTurnstile(env, 'tok')).toBe(false)
  })
})

describe.each([
  ['POST /api/contact', contact, contactBody],
  ['POST /api/custom-request', customRequest, requestBody],
])('%s with Turnstile', (_name, handler, body) => {
  it('sends the email when the token is valid', async () => {
    const res = await post(handler, { ...body, turnstileToken: 'tok' })
    expect(res.status).toBe(200)
    expect(emailsSent).toBe(1)
  })

  it('refuses without a token and sends nothing', async () => {
    const res = await post(handler, body)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/verify you are human/)
    expect(emailsSent).toBe(0)
  })

  it('refuses a rejected token and sends nothing', async () => {
    siteverify = { success: false }
    const res = await post(handler, { ...body, turnstileToken: 'bad' })
    expect(res.status).toBe(400)
    expect(emailsSent).toBe(0)
  })

  it('still works without Turnstile configured (setup period)', async () => {
    const res = await post(handler, body, baseEnv)
    expect(res.status).toBe(200)
    expect(emailsSent).toBe(1)
  })

  it('answers the honeypot silently without calling Turnstile or Resend', async () => {
    const res = await post(handler, { ...body, company: 'spam inc' })
    expect(res.status).toBe(200)
    expect(fetch).not.toHaveBeenCalled()
  })
})
