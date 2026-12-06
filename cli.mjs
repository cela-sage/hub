#!/usr/bin/env node
import path from 'node:path'
import { parseArgs } from 'node:util'
import { syncMedia } from './media/sync.mjs'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    bucket: { type: 'string' },
    folder: { type: 'string', default: 'media' },
    local: { type: 'boolean', default: false },
    prefix: { type: 'string', default: 'media' },
  },
})

if (positionals[0] !== 'media' || !values.bucket) {
  console.error('usage: hub media --bucket <name> [--folder media] [--prefix media] [--local]')
  process.exit(1)
}

const { changed, gone, total } = syncMedia({
  bucket: values.bucket,
  folder: path.resolve(values.folder),
  local: values.local,
  prefix: values.prefix,
})

console.log(`media: ${changed.length} uploaded, ${gone.length} deleted, ${total} in the bucket`)
for (const name of changed) console.log(`  + ${name}`)
for (const name of gone) console.log(`  - ${name}`)
