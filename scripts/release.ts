import { execFileSync } from 'node:child_process'
import { globSync } from 'node:fs'
import path from 'node:path'
import pack from '../package.json' with { type: 'json' }

const root = path.resolve(import.meta.dirname, '..')
const tag = `v${pack.version}`

const run = (program: string, ...args: string[]): string =>
  execFileSync(program, args, { cwd: root, encoding: 'utf8' }).trim()

const publish = (): void => {
  run('pnpm', 'pack')
  const notes = "Install with pnpm add and the address of this release's .tgz file."
  const target = run('git', 'rev-parse', 'HEAD')
  run('gh', 'release', 'create', tag, ...globSync('*.tgz', { cwd: root }), '--title', tag, '--notes', notes, '--target', target)
  console.log(`${tag} is out.`)
}

// A version that is out never changes, so code that moved on without a new one would reach nobody.
const isOut = run('git', 'tag', '--list', tag) !== ''
const changed = isOut ? run('git', 'diff', '--name-only', tag, '--', 'package.json', ...pack.files) : ''
if (changed) throw new Error(`${tag} is out already. Set a new version in package.json to publish:\n${changed}`)

if (isOut) console.log(`${tag} is out already, and nothing it ships changed.`)
else if (process.argv.includes('--check')) console.log(`A merge publishes ${tag}.`)
else publish()
