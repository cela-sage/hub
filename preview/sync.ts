import { pullRequestOf } from './github.ts'
import { Worker } from './worker.ts'

const unpreview = (name: string): void => {
  try {
    Worker.unpreview(name)
  } catch (error) {
    console.log(`[hub] No Preview named ${name} was deleted.`, error)
  }
}

export const syncPreview = async (title: string): Promise<void> => {
  const pullRequest = pullRequestOf(title)
  const { commit, previous } = pullRequest
  const heading = `**${title} for this pull request**`

  if (pullRequest.closed) {
    unpreview(commit)
    return pullRequest.amend(`${heading}\n\nThe Preview was deleted when the pull request closed.`)
  }

  const url = Worker.preview(commit)
  await pullRequest.comment(
    `${heading}\n\n${url}\n\nBuilt from \`${commit}\`. Each push replaces it with the new commit's Preview.`,
  )
  console.log(`preview: ${url}`)
  if (previous) unpreview(previous)
}
