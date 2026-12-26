export interface HubEvent {
  context?: object
  headers?: Headers
  path?: string
  req?: { headers?: Headers }
  url?: URL
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && !!value

export const dig = (from: unknown, ...keys: string[]): unknown =>
  keys.reduce<unknown>((found, key) => (isRecord(found) ? found[key] : undefined), from)

// Nitro 3 hands the Worker's bindings over on the request, and Nitro 2 on the event's context.
export const bindingsOf = (event: HubEvent): Record<string, unknown> => {
  const env = dig(event.req, 'runtime', 'cloudflare', 'env') ?? dig(event.context, 'cloudflare', 'env')
  if (!isRecord(env)) throw new Error('[hub] This request has no Cloudflare bindings. Run on Workers or under wrangler.')
  return env
}

export const headersOf = (event: HubEvent): Headers => event.req?.headers ?? event.headers ?? new Headers()

export const addressOf = (event: HubEvent): URL =>
  event.url ?? new URL(event.path ?? '', `https://${headersOf(event).get('host')}`)
