import type { NuxtModule } from 'nuxt/schema'

export interface HubOptions {
  bucket?: string
  database?: string
  media?: { folder?: string; prefix?: string; route?: string }
}

declare module 'nuxt/schema' {
  interface PublicRuntimeConfig {
    hub: { mediaBase: string }
  }
}

declare const hub: NuxtModule<HubOptions>
export default hub
