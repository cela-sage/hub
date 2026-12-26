import type { R2Bucket, Headers as WorkersHeaders } from '@cloudflare/workers-types'
import { addressOf, bindingsOf, headersOf, type HubEvent } from './bindings.ts'
import { serveNearby } from './nearby.ts'

export interface ServeOptions {
  cacheControl?: string
}

export interface MediaRoute {
  binding: string
  prefix: string
  route: string
}

const IMMUTABLE = 'public, max-age=31536000, immutable'

const TYPES: Record<string, string> = {
  avif: 'image/avif',
  css: 'text/css; charset=utf-8',
  dmg: 'application/x-apple-diskimage',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  txt: 'text/plain; charset=utf-8',
  webm: 'video/webm',
  webp: 'image/webp',
  woff2: 'font/woff2',
  zip: 'application/zip',
}

const isBucket = (value: unknown): value is R2Bucket =>
  typeof value === 'object' && !!value && 'get' in value && 'put' in value

const find = (event: HubEvent, binding: string): R2Bucket => {
  const bucket = bindingsOf(event)[binding]
  if (!isBucket(bucket)) throw new Error(`[hub] The R2 binding ${binding} is missing.`)
  return bucket
}

const answer = async (
  bucket: R2Bucket,
  key: string,
  asked: Headers,
  { cacheControl }: ServeOptions = {},
): Promise<Response | undefined> => {
  const conditions = asked as unknown as WorkersHeaders
  const object = await bucket.get(key, { range: conditions, onlyIf: conditions })
  if (!object) return undefined

  const headers = new Headers({
    'accept-ranges': 'bytes',
    'content-type': TYPES[key.split('.').pop() ?? ''] ?? 'application/octet-stream',
    etag: object.httpEtag,
  })
  if (cacheControl) headers.set('cache-control', cacheControl)

  if (!('body' in object)) return new Response(undefined, { status: 304, headers })

  const { range, size } = object
  const stream = object.body as unknown as ReadableStream
  if (!range || !asked.has('range')) {
    headers.set('content-length', String(size))
    return new Response(stream, { headers })
  }

  const { length: span, offset = 0, suffix }: { length?: number; offset?: number; suffix?: number } = range
  const start = typeof suffix === 'number' ? size - suffix : offset
  const length = suffix ?? span ?? size - start
  headers.set('content-range', `bytes ${start}-${start + length - 1}/${size}`)
  headers.set('content-length', String(length))
  return new Response(stream, { status: 206, headers })
}

const serve = (
  event: HubEvent,
  binding: string,
  key: string,
  options?: ServeOptions,
): Promise<Response | undefined> => answer(find(event, binding), key, headersOf(event), options)

// `v` carries the file's content hash, so only an address that has it can keep its copy for a year near visitors.
const media = async (event: HubEvent, { binding, prefix, route }: MediaRoute): Promise<Response> => {
  const { href, pathname, searchParams } = addressOf(event)
  const name = decodeURIComponent(pathname.slice(route.length + 1))
  if (!name || name.includes('..')) return new Response('Not found.', { status: 404 })

  const read = (asked: Headers): Promise<Response | undefined> =>
    answer(find(event, binding), `${prefix}/${name}`, asked, { cacheControl: IMMUTABLE })
  const found = searchParams.has('v') ? await serveNearby(event, href, read) : await read(headersOf(event))
  return found ?? new Response('Not found.', { status: 404 })
}

export const Bucket = { find, media, serve }
