import z from 'zod'
import { wrangler } from '../wrangler.ts'

const Published = z.object({ preview: z.object({ urls: z.tuple([z.url()], z.url()) }) })

// Wrangler prints its upload progress on stdout ahead of the object that --json asks for.
const jsonIn = (output: string): unknown => JSON.parse(/^\{$.*^\}$/ms.exec(output)?.[0] ?? output)

export const Worker = {
  preview: (name: string): string =>
    Published.parse(jsonIn(wrangler(['preview', '--name', name, '--message', name, '--json']))).preview.urls[0],
  unpreview: (name: string): void => {
    wrangler(['preview', 'delete', '--name', name, '--skip-confirmation'])
  },
}
