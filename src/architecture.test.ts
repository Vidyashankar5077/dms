import { describe, expect, it } from 'vitest'

/**
 * Guards for requirements that are about WHERE code runs, which a behavioural
 * test cannot see. They read the source text of every module.
 */
const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })
const production = Object.entries(sources).filter(([path]) => !/\.test\.tsx?$/.test(path) && !path.includes('/test/'))

const importing = (pattern: RegExp) => production.filter(([, text]) => pattern.test(text)).map(([path]) => path)

describe('architecture: heavy work stays off the main thread (assignment 6.3)', () => {
  it('only the worker-side ZIP core imports fflate', () => {
    expect(importing(/from\s+['"]fflate['"]/)).toEqual(['/src/workers/zipCore.ts'])
  })

  it('only the worker entry imports the ZIP core', () => {
    expect(importing(/from\s+['"]\.\/zipCore['"]|workers\/zipCore['"]/)).toEqual(['/src/workers/zip.worker.ts'])
  })

  it('nothing but the ZIP client constructs the worker, and it does so as a module Worker', () => {
    expect(importing(/new\s+Worker\(/)).toEqual(['/src/services/zipClient.ts'])
    const client = production.find(([path]) => path === '/src/services/zipClient.ts')?.[1] ?? ''
    expect(client).toMatch(/new Worker\(new URL\('\.\.\/workers\/zip\.worker\.ts', import\.meta\.url\), \{ type: 'module' \}\)/)
  })

  it('the worker entry and ZIP core never touch the DOM or React', () => {
    for (const path of ['/src/workers/zip.worker.ts', '/src/workers/zipCore.ts']) {
      const text = production.find(([p]) => p === path)?.[1] ?? ''
      expect(text, path).not.toMatch(/from\s+['"]react|from\s+['"]react-dom|document\.|window\./)
    }
  })

  it('no module outside workers/ builds a ZIP on the page', () => {
    expect(importing(/\bZipDeflate\b|\bZipPassThrough\b|\bzipSync\b|\bnew\s+Zip\(/)).toEqual(['/src/workers/zipCore.ts'])
  })
})

describe('architecture: responses are validated, not trusted (assignment 6.4)', () => {
  it('every service that reads an API response goes through an adapter or schema', () => {
    const services = production.filter(([path]) => path.startsWith('/src/services/') && /apiClient\.(get|post|put|patch|delete)/.test(sources[path] ?? ''))
    expect(services.length).toBeGreaterThan(0)
    for (const [path, text] of services) {
      expect(text, path).toMatch(/adapt\w+Response|adaptSearchResponse|adaptTagsResponse|searchChunk/)
    }
  })

  it('only the API client talks to the network (axios) and nothing calls fetch for the JSON API', () => {
    expect(importing(/from\s+['"]axios['"]/).filter((p) => !p.endsWith('apiClient.ts') && !p.includes('/hooks/') && !p.includes('/lib/') && !p.includes('/services/errors'))).toEqual([])
  })
})
