import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import path from 'node:path'

const COMPILED_BY_THE_APP = /^(app|server)\//
const NOT_SHIPPED = /^(dist|node_modules|scripts)\//
const TS_IMPORT = /(from\s+['"]\.{1,2}\/[^'"]+)\.ts(['"])/g

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')

const sources = readdirSync(root, { encoding: 'utf8', recursive: true }).filter(
  (file) => file.endsWith('.ts') && !COMPILED_BY_THE_APP.test(file) && !NOT_SHIPPED.test(file),
)

rmSync(dist, { force: true, recursive: true })
for (const source of sources) {
  const target = path.join(dist, source.replace(/\.ts$/, '.js'))
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, stripTypeScriptTypes(readFileSync(path.join(root, source), 'utf8')).replace(TS_IMPORT, '$1.js$2'))
}
chmodSync(path.join(dist, 'cli.js'), 0o755)

console.log(`built ${sources.length} files into dist/`)
