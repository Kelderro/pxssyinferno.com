/**
 * Cloudflare Turnstile verification for the form endpoints
 * (/api/contact, /api/custom-request).
 *
 * Kept outside functions/ on purpose: every file under functions/ becomes a
 * Pages route. The functions import it and Wrangler bundles it in.
 *
 * Env:
 *   TURNSTILE_SECRET_KEY  (secret) from the Turnstile widget in the Cloudflare
 *                         dashboard. While it is unset, verification is skipped
 *                         so the forms keep working during setup; set it
 *                         together with PUBLIC_TURNSTILE_SITE_KEY (build-time).
 */

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/**
 * Returns true when the request may proceed: either Turnstile isn't
 * configured yet, or Cloudflare confirms the token. Fails closed on a
 * missing token, a rejected token or an unreachable siteverify endpoint.
 */
export async function verifyTurnstile(env, token, remoteIp) {
  if (!env.TURNSTILE_SECRET_KEY) return true
  const response = String(token || '').trim()
  // Real tokens are well under this; anything longer is not one.
  if (!response || response.length > 2048) return false

  const form = new FormData()
  form.append('secret', env.TURNSTILE_SECRET_KEY)
  form.append('response', response)
  if (remoteIp) form.append('remoteip', remoteIp)

  try {
    const res = await fetch(SITEVERIFY_URL, { method: 'POST', body: form })
    if (!res.ok) return false
    const outcome = await res.json()
    return outcome?.success === true
  } catch {
    return false
  }
}

export const TURNSTILE_FAILED_MESSAGE =
  'Please complete the "verify you are human" check and try again.'
