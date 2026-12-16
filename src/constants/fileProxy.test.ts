import { describe, expect, it } from 'vitest'
import { FILE_PROXY_HOST, FILE_PROXY_PREFIX } from './fileProxy'

// The production rewrite (vercel.json) and the dev/preview proxy (vite.config.ts) repeat the
// constants; these checks keep the three copies in step.
const configs = import.meta.glob<string>(['/vercel.json', '/vite.config.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('file proxy configuration', () => {
  it('vercel.json rewrites the prefix to the bucket before the SPA fallback, which skips it', () => {
    const vercel = JSON.parse(configs['/vercel.json'] ?? '{}') as {
      rewrites: { source: string; destination: string }[]
    }
    const [first, ...rest] = vercel.rewrites
    expect(first).toEqual({
      source: `${FILE_PROXY_PREFIX}/:path*`,
      destination: `https://${FILE_PROXY_HOST}/:path*`,
    })
    const spa = rest.find((rule) => rule.destination === '/index.html')
    expect(spa?.source).toContain(`${FILE_PROXY_PREFIX.slice(1)}/`)
  })

  it('vite.config.ts proxies the same prefix to the same host', () => {
    const vite = configs['/vite.config.ts'] ?? ''
    expect(vite).toContain(`const FILE_PROXY_PREFIX = '${FILE_PROXY_PREFIX}'`)
    expect(vite).toContain(`target: 'https://${FILE_PROXY_HOST}'`)
  })
})
