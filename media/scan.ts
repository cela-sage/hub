import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

export const scanMedia = (folder: string): Record<string, string> => {
  const versions: Record<string, string> = {}
  if (!existsSync(folder)) return versions

  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
  for (const file of files) {
    const name = path.relative(folder, file).split(path.sep).join('/')
    versions[name] = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12)
  }
  return versions
}
