import { dig, headersOf, type HubEvent } from './bindings.ts'

interface NearbyCache {
  match: (request: Request) => Promise<Response | undefined>
  put: (request: Request, response: Response) => Promise<void>
}

interface Background {
  waitUntil: (work: Promise<unknown>) => void
}

type Read = (asked: Headers) => Promise<Response | undefined>

const isCache = (value: unknown): value is NearbyCache =>
  typeof value === 'object' && !!value && 'match' in value && 'put' in value

const isBackground = (value: unknown): value is Background =>
  typeof value === 'object' && !!value && 'waitUntil' in value

const keep = async (cache: NearbyCache, address: string, read: Read): Promise<void> => {
  const whole = await read(new Headers())
  if (whole) await cache.put(new Request(address), whole)
}

// A Worker answers ahead of Cloudflare's cache, which refuses parts of a file, so the whole file is copied there
// behind the first answer.
export const serveNearby = async (event: HubEvent, address: string, read: Read): Promise<Response | undefined> => {
  const asked = headersOf(event)
  const cache = dig(globalThis, 'caches', 'default')
  const background = dig(event.req, 'runtime', 'cloudflare', 'context') ?? dig(event.context, 'cloudflare', 'context')
  if (!isCache(cache) || !isBackground(background)) return read(asked)

  const copy = await cache.match(new Request(address, { headers: asked }))
  if (copy) return copy

  const found = await read(asked)
  if (found) {
    background.waitUntil(
      keep(cache, address, read).catch((error: unknown) => console.error(`[hub] ${address} was not cached.`, error)),
    )
  }
  return found
}
