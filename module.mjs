import { createJiti } from 'jiti'

// Node refuses to strip types under node_modules, so this loader and bin/hub.mjs are the package's only JavaScript.
export default await createJiti(import.meta.url).import('./module.ts', { default: true })
