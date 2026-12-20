#!/usr/bin/env node
import path from 'node:path'
import { parseArgs } from 'node:util'
import { syncMedia } from './media/sync.ts'
import { syncPreview } from './preview/sync.ts'

const usage = (): never => {
  console.error(
    [
      'usage: hub media --bucket <name> [--folder media] [--prefix media] [--local]',
      '       hub preview [--title Preview]',
    ].join('\n'),
  )
  process.exit(1)
}

const media = (args: string[]): void => {
  const { values } = parseArgs({
    args,
    options: {
      bucket: { type: 'string' },
      folder: { type: 'string', default: 'media' },
      local: { type: 'boolean', default: false },
      prefix: { type: 'string', default: 'media' },
    },
  })

  const { changed, gone, total } = syncMedia({
    bucket: values.bucket ?? usage(),
    folder: path.resolve(values.folder),
    local: values.local,
    prefix: values.prefix,
  })

  console.log(`media: ${changed.length} uploaded, ${gone.length} deleted, ${total} in the bucket`)
  for (const name of changed) console.log(`  + ${name}`)
  for (const name of gone) console.log(`  - ${name}`)
}

const preview = (args: string[]): Promise<void> => {
  const { values } = parseArgs({ args, options: { title: { type: 'string', default: 'Preview' } } })
  return syncPreview(values.title)
}

const COMMANDS: Record<string, (args: string[]) => void | Promise<void>> = { media, preview }

const [name = '', ...args] = process.argv.slice(2)
const command = COMMANDS[name] ?? usage
await command(args)
