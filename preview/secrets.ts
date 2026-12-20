import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

export interface SecretsSend {
  envFile: string
  repo?: string
}

const FROM_SHELL = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']

export const sendSecrets = ({ envFile, repo }: SecretsSend): string[] => {
  const secrets: Record<string, string> = {}
  for (const name of FROM_SHELL) {
    const value = process.env[name]
    if (value) secrets[name] = value
  }
  if (existsSync(envFile)) secrets.PREVIEW_ENV_FILE = readFileSync(envFile, 'utf8')
  if (!Object.keys(secrets).length) {
    throw new Error('[hub] Nothing to send: set CLOUDFLARE_API_TOKEN in the shell, or add a .env file.')
  }

  const target = repo ? ['--repo', repo] : []
  for (const [name, value] of Object.entries(secrets)) {
    execFileSync('gh', ['secret', 'set', name, ...target], { input: value, stdio: ['pipe', 'inherit', 'inherit'] })
  }
  return Object.keys(secrets)
}
