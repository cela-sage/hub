import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { wrangler } from '../wrangler.ts'
import { scanMedia } from './scan.ts'

export interface MediaSync {
  bucket: string
  folder: string
  local: boolean
  prefix: string
}

export interface MediaSynced {
  changed: string[]
  gone: string[]
  total: number
}

const MANIFEST = '.manifest.json'

const isManifest = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' && !!value && Object.values(value).every((hash) => typeof hash === 'string')

export const syncMedia = ({ bucket, folder, local, prefix }: MediaSync): MediaSynced => {
  const manifest = path.join(mkdtempSync(path.join(tmpdir(), 'hub-media-')), MANIFEST)
  const object = (verb: 'delete' | 'get' | 'put', name: string, ...rest: string[]): string =>
    wrangler(['r2', 'object', verb, `${bucket}/${prefix}/${name}`, ...rest, local ? '--local' : '--remote'])

  // Wrangler cannot list a bucket, so each sync leaves a manifest of what it published for the next one.
  const published = (): Record<string, string> => {
    try {
      object('get', MANIFEST, '--file', manifest)
    } catch {
      return {}
    }
    const found: unknown = JSON.parse(readFileSync(manifest, 'utf8'))
    if (!isManifest(found)) throw new Error(`[hub] ${prefix}/${MANIFEST} in ${bucket} is not a map of file to hash.`)
    return found
  }

  const here = scanMedia(folder)
  const there = published()
  const changed = Object.keys(here).filter((name) => there[name] !== here[name])
  const gone = Object.keys(there).filter((name) => !(name in here))

  for (const name of changed) object('put', name, '--file', path.join(folder, name))
  for (const name of gone) object('delete', name)

  writeFileSync(manifest, JSON.stringify(here, undefined, 2))
  object('put', MANIFEST, '--file', manifest)

  return { changed, gone, total: Object.keys(here).length }
}
