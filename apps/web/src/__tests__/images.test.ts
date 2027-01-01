import { describe, it, expect, vi } from 'vitest'

// The real sanity.ts needs PUBLIC_SANITY_* env vars; build URLs with the real
// image-url builder against a test project instead.
vi.mock('../lib/sanity', async () => {
  const { default: imageUrlBuilder } = await import('@sanity/image-url')
  const builder = imageUrlBuilder({ projectId: 'test', dataset: 'production' })
  return { urlFor: (source: unknown) => builder.image(source as any) }
})

const { imageDimensions, responsiveImage, cardImage, contentImage, thumbnailImage, cardLoading } =
  await import('../lib/images')

const portrait = { asset: { _ref: 'image-abc123-1010x1346-jpg' } }
const small = { asset: { _ref: 'image-def456-400x300-png' } }

const params = (url: string) => new URL(url).searchParams
const widthsOf = (srcset: string) =>
  srcset.split(', ').map((c) => Number(c.split(' ')[1].replace('w', '')))

describe('imageDimensions', () => {
  it('reads the original size from the asset reference', () => {
    expect(imageDimensions(portrait)).toEqual({ width: 1010, height: 1346 })
  })

  it('also reads a dereferenced asset _id', () => {
    expect(imageDimensions({ asset: { _id: 'image-abc123-1010x1346-jpg' } })).toEqual({
      width: 1010,
      height: 1346,
    })
  })

  it('applies the crop set in the Studio', () => {
    const cropped = { ...portrait, crop: { top: 0.25, bottom: 0.25, left: 0.1, right: 0.1 } }
    expect(imageDimensions(cropped)).toEqual({ width: 808, height: 673 })
  })

  it('returns null for something that is not a Sanity image', () => {
    expect(imageDimensions(undefined)).toBeNull()
    expect(imageDimensions({ asset: { _ref: 'file-abc-pdf' } })).toBeNull()
  })
})

describe('responsiveImage', () => {
  it('builds a srcset of auto-format URLs at each width, with intrinsic size from the image', () => {
    const img = contentImage(portrait)
    expect(widthsOf(img.srcset)).toEqual([480, 800])
    for (const candidate of img.srcset.split(', ')) {
      const p = params(candidate.split(' ')[0])
      expect(p.get('auto')).toBe('format')
      expect(p.get('h')).toBeNull() // natural aspect ratio, no forced crop
    }
    // 1010 wide original: 1200 and 1600 are dropped, never upscaled
    expect(img.width).toBe(800)
    expect(img.height).toBe(Math.round(800 * (1346 / 1010)))
    expect(img.sizes).toContain('848px')
  })

  it('crops square images to width × width', () => {
    const img = cardImage(portrait)
    // Square limit is the short side (1010)
    expect(widthsOf(img.srcset)).toEqual([320, 480, 640, 800, 1000])
    const p = params(img.srcset.split(', ').at(-1)!.split(' ')[0])
    expect([p.get('w'), p.get('h'), p.get('fit')]).toEqual(['1000', '1000', 'crop'])
    expect([img.width, img.height]).toEqual([1000, 1000])
  })

  it('uses the middle candidate as the plain src fallback', () => {
    const img = cardImage(portrait)
    expect(params(img.src).get('w')).toBe('640')
  })

  it('serves a small original at its own size instead of nothing', () => {
    const img = responsiveImage(small, { widths: [480, 800], sizes: '100vw' })
    expect(widthsOf(img.srcset)).toEqual([400])
    expect([img.width, img.height]).toEqual([400, 300])
  })

  it('still works when the size cannot be read (asset known only by URL)', () => {
    const byUrl = {
      asset: { url: 'https://cdn.sanity.io/images/test/production/abc123-1010x1346.jpg' },
    }
    expect(imageDimensions(byUrl)).toBeNull()
    const img = responsiveImage(byUrl, { widths: [480, 800], sizes: '100vw' })
    expect(widthsOf(img.srcset)).toEqual([480, 800])
  })
})

describe('thumbnailImage', () => {
  it('gives 1x/2x/3x square candidates at the CSS size', () => {
    const t = thumbnailImage(portrait, 80)
    expect(t.srcset.split(', ').map((c) => c.split(' ')[1])).toEqual(['1x', '2x', '3x'])
    expect(params(t.srcset.split(', ')[1].split(' ')[0]).get('w')).toBe('160')
    expect([t.width, t.height]).toEqual([80, 80])
  })
})

describe('cardLoading', () => {
  it('loads the first row eagerly, the first card at high priority, the rest lazily', () => {
    expect(cardLoading(0)).toEqual({ loading: 'eager', fetchpriority: 'high' })
    expect(cardLoading(1)).toEqual({ loading: 'eager', fetchpriority: 'auto' })
    expect(cardLoading(2)).toEqual({ loading: 'eager', fetchpriority: 'auto' })
    expect(cardLoading(3)).toEqual({ loading: 'lazy' })
  })
})
