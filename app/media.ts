import { versions } from '#build/hub/media'
import { useRuntimeConfig } from '#imports'

export type MediaPath = keyof typeof versions

export const media = (path: MediaPath): string =>
  `${useRuntimeConfig().public.hub.mediaBase}/${path}?v=${versions[path]}`
