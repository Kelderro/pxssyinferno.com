import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

// The Content-Security-Policy (security.csp in astro.config.mjs) allows only
// hashed scripts and styles. Browsers block inline event handlers
// (onclick="...") and style="..." attributes under it, including ones built in
// JS template strings for innerHTML, and nothing fails at build time. Use
// addEventListener (or a delegated listener) and classes / el.style instead.
const SRC = join(__dirname, '..')

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === '__tests__' ? [] : files(p)
    return /\.(astro|ts|js)$/.test(e.name) ? [p] : []
  })
}

const offenders = (re: RegExp) =>
  files(SRC).flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .map((line, i) => (re.test(line) ? `${relative(SRC, f)}:${i + 1}: ${line.trim()}` : null))
      .filter(Boolean),
  )

describe('markup the CSP would block', () => {
  it('has no inline event handler attributes', () => {
    expect(offenders(/<[^>]*\son[a-z]+\s*=\s*["'{]/i)).toEqual([])
  })

  it('has no inline style attributes', () => {
    expect(offenders(/<[^>]*\sstyle\s*=\s*["'{`]/i)).toEqual([])
  })
})
