import { test, expect, type APIRequestContext } from '@playwright/test'

// These run against real deployments, production included. Keep them harmless: no
// orders, no emails and no changes to content. Only test what must work on every
// deployment, so a failure means that the site is really broken.

type SmokeWindow = typeof globalThis & { cspViolations: string[] }

const missingPath = '/this-page-does-not-exist'

/** Shows a warning on the GitHub Actions run, without failing the test. */
const warn = (message: string) => console.log(`\n::warning::${message}`)

/** Paths of all pages in the sitemap. Its URLs always have the production host. */
async function pagePaths(request: APIRequestContext) {
  const response = await request.get('/sitemap-0.xml')
  expect(response.status(), 'status of the sitemap').toBe(200)
  const urls = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)]
  return urls.map(([, url]) => new URL(url).pathname)
}

test('every page loads without errors or CSP violations', async ({ page, baseURL }) => {
  test.slow()
  await page.addInitScript(() => {
    const target = window as unknown as SmokeWindow
    target.cspViolations = []
    document.addEventListener('securitypolicyviolation', (event) => {
      target.cspViolations.push(`${event.violatedDirective}: ${event.blockedURI || 'inline'}`)
    })
  })

  let errors: string[] = []
  const origin = new URL(baseURL!).origin
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    const { url } = message.location()
    // Problems at Sanity's image CDN or Turnstile are not caused by the deployment.
    if (message.type() !== 'error' || !url.startsWith(origin)) return
    // The browser logs the 404 status of the 404 page itself.
    if (url.endsWith(missingPath)) return
    errors.push(message.text())
  })

  const paths = await pagePaths(page.request)
  expect(paths, 'pages in the sitemap').toEqual(
    expect.arrayContaining(['/', '/shop/', '/contact/', '/faq/', '/about/', '/terms/']),
  )

  for (const path of [...paths, missingPath]) {
    errors = []
    const response = await page.goto(path)
    expect(response?.status(), `status of ${path}`).toBe(path === missingPath ? 404 : 200)
    await expect(page.locator('h1').first(), `heading on ${path}`).toBeVisible()
    const violations = await page.evaluate(() => (window as unknown as SmokeWindow).cspViolations)
    expect(violations, `CSP violations on ${path}`).toEqual([])
    expect(errors, `errors on ${path}`).toEqual([])
  }
})

test('a product can be added to the cart', async ({ page }) => {
  const products = (await pagePaths(page.request)).filter((path) => path.startsWith('/products/'))
  expect(products.length, 'products in the sitemap').toBeGreaterThan(0)

  for (const path of products) {
    await page.goto(path)
    const addButton = page.locator('#add-to-cart-btn')
    // Made-to-order pieces have a request form instead.
    if ((await addButton.count()) === 0) continue

    for (const group of ['#size-group', '#color-group']) {
      const option = page.locator(`${group} button:enabled`).first()
      if (await option.isVisible()) await option.click()
    }
    if (await addButton.isDisabled()) continue

    await addButton.click()
    await expect(page.locator('#cart-items [data-action="increase"]')).toHaveCount(1)
    await expect(page.locator('#checkout-btn')).toBeEnabled()
    return
  }

  warn('No product can be added to the cart. Expected only when everything is sold out.')
})

// Requests that each function rejects before it does anything.
const rejected = [
  { path: '/api/checkout', data: '{"items":[]}', error: 'Your cart is empty.' },
  { path: '/api/contact', data: 'not JSON', error: 'Invalid request body.' },
  { path: '/api/custom-request', data: 'not JSON', error: 'Invalid request body.' },
  { path: '/api/stripe-webhook', data: '{}', error: 'Invalid signature.' },
]

for (const { path, data, error } of rejected) {
  test(`${path} runs`, async ({ request }) => {
    const response = await request.post(path, {
      data: Buffer.from(data),
      headers: { 'content-type': 'application/json' },
    })
    expect(response.headers()['content-type']).toContain('application/json')
    const body = await response.json()

    // A preview can have fewer settings than production, so this only warns.
    if (response.status() === 500 && /not configured/.test(body.error)) {
      warn(`${path} on this deployment: ${body.error}`)
      return
    }
    expect({ status: response.status(), ...body }).toEqual({ status: 400, error })
  })
}
