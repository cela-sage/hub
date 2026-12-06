import path from 'node:path'
import { addImports, addServerHandler, addServerImports, addTemplate, defineNuxtModule } from 'nuxt/kit'
import { scanMedia } from './media/scan.ts'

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

const quoted = (value: string): string => JSON.stringify(value)

const serverUtils = ({ bucket, database }: HubOptions): string =>
  [
    `import type { HubEvent } from '@cela/hub/server/bindings'`,
    `export { bindingsOf as useBindings } from '@cela/hub/server/bindings'`,
    database && `import { databaseOf } from '@cela/hub/server/database'`,
    database && `export const useDatabase = (event: HubEvent) => databaseOf(event, ${quoted(database)})`,
    bucket && `import { Bucket, type ServeOptions } from '@cela/hub/server/bucket'`,
    bucket && `export const useBucket = (event: HubEvent) => Bucket.find(event, ${quoted(bucket)})`,
    bucket &&
      `export const serveBucket = (event: HubEvent, key: string, options?: ServeOptions) => Bucket.serve(event, ${quoted(bucket)}, key, options)`,
  ]
    .filter((line) => typeof line === 'string')
    .join('\n')

const mediaRoute = (binding: string, prefix: string, route: string): string =>
  [
    `import type { HubEvent } from '@cela/hub/server/bindings'`,
    `import { Bucket } from '@cela/hub/server/bucket'`,
    `export default (event: HubEvent) => Bucket.media(event, { binding: ${quoted(binding)}, prefix: ${quoted(prefix)}, route: ${quoted(route)} })`,
  ].join('\n')

export default defineNuxtModule<HubOptions>({
  meta: { name: '@cela/hub', configKey: 'hub' },
  setup: (options, nuxt) => {
    const { bucket, database, media } = options
    nuxt.options.build.transpile.push('@cela/hub')

    const server = addTemplate({ filename: 'hub/server.ts', write: true, getContents: () => serverUtils(options) })
    addServerImports(
      ['useBindings', database && 'useDatabase', bucket && 'useBucket', bucket && 'serveBucket']
        .filter((name) => typeof name === 'string')
        .map((name) => ({ name, from: server.dst })),
    )

    if (!media) return
    const folder = path.resolve(nuxt.options.rootDir, media.folder ?? 'media')
    const route = media.route ?? '/media'
    nuxt.options.runtimeConfig.public.hub = { mediaBase: route }

    addTemplate({
      filename: 'hub/media.ts',
      write: true,
      getContents: () => `export const versions = ${JSON.stringify(scanMedia(folder), undefined, 2)} as const\n`,
    })
    addImports({ name: 'media', from: '@cela/hub/app/media' })

    if (nuxt.options.dev) {
      nuxt.options.watch.push(folder)
      nuxt.hook('nitro:config', (config) => {
        config.publicAssets = [...(config.publicAssets ?? []), { dir: folder, baseURL: route }]
      })
      return
    }

    if (!bucket) throw new Error('[hub] `media` needs `bucket`, the R2 binding that holds the files in production.')
    const handler = addTemplate({
      filename: 'hub/media-route.ts',
      write: true,
      getContents: () => mediaRoute(bucket, media.prefix ?? 'media', route),
    })
    addServerHandler({ route: `${route}/**`, handler: handler.dst })
  },
})
