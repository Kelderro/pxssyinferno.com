/**
 * Responsive Sanity images: one `src` plus a `srcset` of widths, a `sizes`
 * hint, and intrinsic `width`/`height` so the browser reserves the right space
 * (no layout shift) and downloads only what the slot needs.
 *
 * Images use Sanity's `auto=format`, so browsers that accept AVIF or WebP get
 * those and others get the original format.
 */
import { urlFor } from './sanity'

/** Sanity image as stored on a document: `{ asset: { _ref }, crop?, hotspot? }`. */
type SanityImage = {
  asset?: { _ref?: string; _id?: string }
  crop?: { top?: number; bottom?: number; left?: number; right?: number }
  [key: string]: unknown
}

export type ResponsiveImage = {
  src: string
  srcset: string
  sizes: string
  width: number
  height: number
}

/**
 * Pixel size of the image as Sanity will serve it: the original size (encoded
 * in the asset id, `image-<hash>-<w>x<h>-<ext>`) minus any crop set in the
 * Studio. null when it can't be read.
 */
export function imageDimensions(image: unknown): { width: number; height: number } | null {
  const img = image as SanityImage | null
  const id = img?.asset?._ref || img?.asset?._id || ''
  const m = /-(\d+)x(\d+)-[a-z0-9]+$/i.exec(id)
  if (!m) return null
  const c = img?.crop || {}
  const width = Math.round(Number(m[1]) * (1 - (c.left || 0) - (c.right || 0)))
  const height = Math.round(Number(m[2]) * (1 - (c.top || 0) - (c.bottom || 0)))
  return width > 0 && height > 0 ? { width, height } : null
}

/**
 * Build the attributes for a responsive <img>.
 *
 * @param widths  candidate widths in CSS pixels at 1x and above, ascending.
 *                Widths larger than the original are dropped (no upscaling).
 * @param sizes   how wide the image is drawn, as a `sizes` attribute.
 * @param square  crop to a square (cards, the product gallery). The crop is
 *                centred on the hotspot set in the Studio.
 */
export function responsiveImage(
  image: unknown,
  { widths, sizes, square = false }: { widths: readonly number[]; sizes: string; square?: boolean },
): ResponsiveImage {
  const dims = imageDimensions(image)
  const maxSource = dims ? (square ? Math.min(dims.width, dims.height) : dims.width) : Infinity
  let usable = [...widths].sort((a, b) => a - b).filter((w) => w <= maxSource)
  // Small original: offer it at its own size rather than nothing.
  if (!usable.length) usable = [Number.isFinite(maxSource) ? maxSource : widths[0]]

  const urlAt = (w: number) => {
    const b = urlFor(image as any)
      .width(w)
      .auto('format')
    return (square ? b.height(w).fit('crop') : b).url()
  }

  const largest = usable[usable.length - 1]
  const ratio = square ? 1 : dims ? dims.height / dims.width : 1
  return {
    // Middle candidate as the fallback for browsers that ignore srcset.
    src: urlAt(usable[Math.floor((usable.length - 1) / 2)]),
    srcset: usable.map((w) => `${urlAt(w)} ${w}w`).join(', '),
    sizes,
    width: largest,
    height: Math.round(largest * ratio),
  }
}

/** Shared `sizes` for the slots the site uses (see the Tailwind classes in each page). */
export const SIZES = {
  /** Product cards: grid of 1 / 2 (sm) / 3 (lg) columns in max-w-7xl px-6, gap-8. */
  card: '(min-width: 1280px) 390px, (min-width: 1024px) calc((100vw - 112px) / 3), (min-width: 640px) calc((100vw - 80px) / 2), calc(100vw - 48px)',
  /** Product page main image: 7 of 12 columns from lg, full width below. */
  productMain: '(min-width: 1280px) 700px, (min-width: 1024px) 56vw, calc(100vw - 48px)',
  /** Content column of max-w-4xl px-6 (about page hero and inline images). */
  content: '(min-width: 896px) 848px, calc(100vw - 48px)',
} as const

/** Candidate widths per slot, covering 1x to roughly 2-3x displays. */
export const WIDTHS = {
  card: [320, 480, 640, 800, 1000],
  productMain: [480, 640, 800, 1000, 1200, 1600],
  content: [480, 800, 1200, 1600],
} as const

/** Square product card image (shop, category and home grids). Spread onto <img>. */
export const cardImage = (image: unknown) =>
  responsiveImage(image, { widths: WIDTHS.card, sizes: SIZES.card, square: true })

/**
 * Loading hints for the n-th product card in a grid. The first row (up to 3
 * cards at lg) is usually above the fold and holds the page's largest image,
 * so it loads eagerly, with the very first card at high priority; the rest
 * stay lazy.
 */
export function cardLoading(index: number) {
  if (index >= 3) return { loading: 'lazy' as const }
  return {
    loading: 'eager' as const,
    fetchpriority: index === 0 ? ('high' as const) : ('auto' as const),
  }
}

/** Square main image on the product page. */
export const productImage = (image: unknown) =>
  responsiveImage(image, { widths: WIDTHS.productMain, sizes: SIZES.productMain, square: true })

/** Full-width image in the content column, at its own aspect ratio. */
export const contentImage = (image: unknown) =>
  responsiveImage(image, { widths: WIDTHS.content, sizes: SIZES.content })

/**
 * Fixed-size square thumbnail (gallery buttons, cart), as 1x/2x/3x density
 * candidates. `size` is the CSS size in pixels.
 */
export function thumbnailImage(image: unknown, size: number) {
  const urlAt = (d: number) =>
    urlFor(image as any)
      .width(size * d)
      .height(size * d)
      .fit('crop')
      .auto('format')
      .url()
  return {
    src: urlAt(1),
    srcset: [1, 2, 3].map((d) => `${urlAt(d)} ${d}x`).join(', '),
    width: size,
    height: size,
  }
}
