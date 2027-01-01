/**
 * Shared catalog helpers used by the Astro pages (index / shop / product).
 *
 * IMPORTANT: the pricing rule in `effectivePrice()` is intentionally mirrored,
 * in plain JS, inside `functions/api/checkout.js`. If you change how the
 * effective/sale price is calculated here, update it there too. The checkout
 * function is the authoritative source of truth for what a customer is charged.
 *
 * Prices are set manually per currency in Sanity (no FX conversion):
 *   EUR: price / salePrice / variants[].price / choices[].priceDelta
 *   GBP: priceGbp / salePriceGbp / variants[].priceGbp / choices[].priceDeltaGbp
 * The sale window (saleStartDate / saleEndDate) is shared by both currencies.
 */

export const CURRENCIES = ['eur', 'gbp'] as const
export type Currency = (typeof CURRENCIES)[number]
export const DEFAULT_CURRENCY: Currency = 'eur'

export function isCurrency(c: unknown): c is Currency {
  return typeof c === 'string' && (CURRENCIES as readonly string[]).includes(c)
}

export const CURRENCY_SYMBOL: Record<Currency, string> = { eur: '€', gbp: '£' }

export type Variant = {
  color?: string
  size?: string
  stock?: number
  price?: number
  priceGbp?: number
  swatchColor?: string
}

export type CustomChoice = {
  label: string
  priceDelta?: number
  priceDeltaGbp?: number
  swatchColor?: string
}

export type CustomOptionGroup = {
  label: string
  required?: boolean
  showSwatches?: boolean
  choices?: CustomChoice[]
}

export type Product = {
  _id: string
  title: string
  slug?: { current: string }
  price: number
  salePrice?: number
  priceGbp?: number
  salePriceGbp?: number
  saleStartDate?: string
  saleEndDate?: string
  category?: string
  isReadyToShip?: boolean
  variants?: Variant[]
  customOptions?: CustomOptionGroup[]
  images?: any[]
  description?: any
  stock?: number
  mainImage?: any
  hoverImage?: any
}

/**
 * GROQ projection shared by every product query so the pages all read the
 * same real schema fields (no more phantom `sizes` / `isOnSale` / `isSoldOut`).
 */
export const PRODUCT_FIELDS = `
  _id,
  title,
  slug,
  price,
  salePrice,
  priceGbp,
  salePriceGbp,
  saleStartDate,
  saleEndDate,
  category,
  isReadyToShip,
  variants,
  customOptions,
  stock,
  "mainImage": images[0],
  "hoverImage": images[1]
`

export const PRODUCT_DETAIL_FIELDS = `
  _id,
  title,
  slug,
  price,
  salePrice,
  priceGbp,
  salePriceGbp,
  saleStartDate,
  saleEndDate,
  category,
  isReadyToShip,
  variants,
  customOptions,
  description,
  images,
  stock
`

/** A made-to-order piece: "Ready to Ship" switched OFF in Sanity. */
export function isCustom(p: Product): boolean {
  return p?.isReadyToShip === false
}

/** Regular (non-sale) product price in the given currency. 0 if not set. */
export function basePrice(p: Product, currency: Currency = DEFAULT_CURRENCY): number {
  return Number(currency === 'gbp' ? p?.priceGbp : p?.price) || 0
}

/**
 * Price after applying an active sale window, in the given currency.
 * Falls back to the regular price. Returns 0 when the product has no price in
 * that currency. KEEP IN SYNC with functions/api/checkout.js.
 */
export function effectivePrice(
  p: Product,
  currency: Currency = DEFAULT_CURRENCY,
  now: number = Date.now(),
): number {
  const base = basePrice(p, currency)
  const sale = Number(currency === 'gbp' ? p?.salePriceGbp : p?.salePrice)
  if (!sale || sale <= 0 || sale >= base) return base
  const startOk = !p?.saleStartDate || new Date(p.saleStartDate).getTime() <= now
  const endOk = !p?.saleEndDate || new Date(p.saleEndDate).getTime() >= now
  return startOk && endOk ? sale : base
}

export function isOnSale(
  p: Product,
  currency: Currency = DEFAULT_CURRENCY,
  now: number = Date.now(),
): boolean {
  return effectivePrice(p, currency, now) < basePrice(p, currency)
}

/**
 * Price of a single variant: its own override for that currency if set, else
 * the product's effective (sale-aware) price. KEEP IN SYNC with
 * functions/api/checkout.js.
 */
export function variantPrice(
  p: Product,
  v: Variant,
  currency: Currency = DEFAULT_CURRENCY,
  now: number = Date.now(),
): number {
  const vp = Number(currency === 'gbp' ? v?.priceGbp : v?.price)
  if (vp && vp > 0) return vp
  return effectivePrice(p, currency, now)
}

/** Min / max price across a product's variants (for "From €X" display). */
export function variantPriceRange(
  p: Product,
  currency: Currency = DEFAULT_CURRENCY,
  now: number = Date.now(),
): { min: number; max: number; varies: boolean } {
  const vs = Array.isArray(p?.variants) ? p.variants : []
  if (!vs.length) {
    const e = effectivePrice(p, currency, now)
    return { min: e, max: e, varies: false }
  }
  const prices = vs.map((v) => variantPrice(p, v, currency, now))
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return { min, max, varies: max > min }
}

/** Lowest sellable price for a product (the "From" price on cards). */
export function priceFrom(
  p: Product,
  currency: Currency = DEFAULT_CURRENCY,
  now: number = Date.now(),
): number {
  return variantPriceRange(p, currency, now).min
}

/**
 * Whether the product can be shown and sold in this currency: the product (and
 * every variant) resolves to a positive price. Made-to-order pieces need a
 * starting price in that currency, and in £ every option that costs extra in €
 * needs a £ amount too (otherwise the £ estimate would be too low).
 */
export function hasPriceIn(p: Product, currency: Currency, now: number = Date.now()): boolean {
  if (isCustom(p)) {
    if (basePrice(p, currency) <= 0) return false
    if (currency === 'eur') return true
    const groups = Array.isArray(p?.customOptions) ? p.customOptions : []
    return groups.every((g) =>
      (Array.isArray(g?.choices) ? g.choices : []).every(
        (c) => !(choiceDelta(c, 'eur') > 0) || c?.priceDeltaGbp != null,
      ),
    )
  }
  return variantPriceRange(p, currency, now).min > 0
}

/** Added price of a made-to-order choice in this currency (0 if not set). */
export function choiceDelta(c: CustomChoice, currency: Currency = DEFAULT_CURRENCY): number {
  return Number(currency === 'gbp' ? c?.priceDeltaGbp : c?.priceDelta) || 0
}

/** Distinct, in-order sizes derived from the variants array. */
export function productSizes(p: Product): string[] {
  const vs = Array.isArray(p?.variants) ? p.variants : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of vs) {
    const s = (v?.size || '').trim()
    if (s && !seen.has(s)) {
      seen.add(s)
      out.push(s)
    }
  }
  return out
}

/** Distinct colours derived from the variants array. */
export function productColors(p: Product): string[] {
  const vs = Array.isArray(p?.variants) ? p.variants : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of vs) {
    const c = (v?.color || '').trim()
    if (c && !seen.has(c)) {
      seen.add(c)
      out.push(c)
    }
  }
  return out
}

/** Total stock: sum of variant stock, or the fallback `stock` field. */
export function totalStock(p: Product): number {
  const vs = Array.isArray(p?.variants) ? p.variants : []
  if (vs.length) return vs.reduce((acc, v) => acc + (Number(v?.stock) || 0), 0)
  return Number(p?.stock) || 0
}

/** Sold out only applies to ready-to-ship pieces. */
export function isSoldOut(p: Product): boolean {
  if (isCustom(p)) return false
  return totalStock(p) <= 0
}

const formatters: Partial<Record<string, Intl.NumberFormat>> = {}

/**
 * "€340" / "£340" for whole amounts, "€340.50" otherwise, using
 * Intl.NumberFormat. Thousands are grouped: "€1,200".
 */
export function formatPrice(
  n: number | string | undefined | null,
  currency: Currency = DEFAULT_CURRENCY,
): string {
  const num = Number(n) || 0
  const digits = Number.isInteger(num) ? 0 : 2
  const key = currency + digits
  const fmt = (formatters[key] ??= new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }))
  return fmt.format(num)
}

/** Display labels for the category slugs stored on products. */
export const CATEGORY_LABELS: Record<string, string> = {
  jackets: 'Jackets',
  't-shirts': 'T-Shirts',
  bags: 'Bags & Totes',
  accessories: 'Accessories',
}

export function categoryLabel(c?: string): string {
  if (!c) return ''
  return CATEGORY_LABELS[c] || c.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())
}
