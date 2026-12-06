import type { D1Database } from '@cloudflare/workers-types'
import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1'
import { bindingsOf, type HubEvent } from './bindings.ts'

const isDatabase = (value: unknown): value is D1Database =>
  typeof value === 'object' && !!value && 'prepare' in value

export const databaseOf = (event: HubEvent, binding: string): DrizzleD1Database => {
  const database = bindingsOf(event)[binding]
  if (!isDatabase(database)) throw new Error(`[hub] The D1 binding ${binding} is missing.`)
  return drizzle(database)
}
