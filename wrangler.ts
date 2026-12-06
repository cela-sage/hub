import { execFileSync } from 'node:child_process'

// Wrangler comes from PATH, so a script runs the same under `pnpm run`, `pnpm exec` and `pnpm dlx`.
export const wrangler = (args: string[], cwd = process.cwd()): string =>
  execFileSync('wrangler', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
