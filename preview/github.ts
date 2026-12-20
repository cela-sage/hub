import { readFileSync } from 'node:fs'
import z from 'zod'

const Env = z.object({
  GITHUB_API_URL: z.url(),
  GITHUB_EVENT_PATH: z.string().min(1),
  GITHUB_REPOSITORY: z.string().min(1),
  GITHUB_TOKEN: z.string().min(1, 'Pass the workflow token as GITHUB_TOKEN.'),
})

const Event = z.object({
  action: z.string(),
  before: z.string().optional(),
  pull_request: z.object({ head: z.object({ sha: z.string().min(7) }), number: z.number() }),
})

const Comments = z.array(z.object({ body: z.string(), id: z.number() }))

export interface PullRequest {
  amend: (text: string) => Promise<void>
  closed: boolean
  comment: (text: string) => Promise<void>
  commit: string
  previous?: string
}

interface Call {
  method?: 'GET' | 'PATCH' | 'POST'
  text?: string
  url: string
}

const short = (sha: string): string => sha.slice(0, 7)

export const pullRequestOf = (title: string): PullRequest => {
  const env = Env.parse(process.env)
  const event = Event.parse(JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')))
  const issues = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/issues`
  const thread = `${issues}/${event.pull_request.number}/comments`
  const mark = `<!-- hub-preview: ${title} -->`

  const call = async ({ method = 'GET', text, url }: Call): Promise<unknown> => {
    const response = await fetch(url, {
      body: text && JSON.stringify({ body: `${text}\n${mark}` }),
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${env.GITHUB_TOKEN}` },
      method,
    })
    if (!response.ok) throw new Error(`[hub] ${method} ${url} answered ${response.status}.`)
    return response.json()
  }

  const mine = async (): Promise<number | undefined> =>
    Comments.parse(await call({ url: `${thread}?per_page=100` })).findLast(({ body }) => body.includes(mark))?.id

  const rewrite = (id: number, text: string): Promise<unknown> =>
    call({ method: 'PATCH', text, url: `${issues}/comments/${id}` })

  return {
    amend: async (text) => {
      const id = await mine()
      if (id) await rewrite(id, text)
    },
    closed: event.action === 'closed',
    comment: async (text) => {
      const id = await mine()
      await (id ? rewrite(id, text) : call({ method: 'POST', text, url: thread }))
    },
    commit: short(event.pull_request.head.sha),
    previous: event.before && short(event.before),
  }
}
