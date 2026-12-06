# @cela/hub

Cloudflare for a Nuxt app, in one module: the D1 database through Drizzle, an R2 bucket served with partial
downloads, media files with typed paths, and a command that makes a bucket match a folder.

It is built and tested on Nuxt 5 with Nitro 3. The bindings reader also accepts Nitro 2's event, but nothing else
has run on Nitro 2 yet.

## Install

```sh
pnpm add github:cela-sage/hub#v0.1.1
```

```ts
export default defineNuxtConfig({
  modules: ['@cela/hub'],
  hub: {
    database: 'DB',
    bucket: 'FILES',
    media: {},
  },
})
```

`database` and `bucket` are the names of the bindings in the app's wrangler configuration. Every key is optional,
and a helper exists only when its key is set.

## On the server

These are auto-imported in `server/`:

| Helper | What it gives |
| --- | --- |
| `useBindings(event)` | Every binding of the Worker, as unknown values |
| `useDatabase(event)` | The D1 database as a Drizzle client. The app needs `drizzle-orm` |
| `useBucket(event)` | The R2 bucket |
| `serveBucket(event, key, { cacheControl })` | A `Response` for one object, or nothing when the object is missing |

`serveBucket` answers a `Range` request with a 206, which Safari needs before it plays a video, and answers a 304
when the browser's copy is current. A missing binding throws, because that is a deploy mistake and never a state of
the app.

```ts
export default defineHandler(async (event) => {
  const found = await serveBucket(event, 'reports/latest.pdf', { cacheControl: 'public, max-age=60' })
  if (!found) throw createError({ status: 404 })
  return found
})
```

## Media

With `media` set, a folder of the app is the source of its large files, and the bucket mirrors it under a prefix.
The defaults are the folder `media/`, the prefix `media` and the route `/media`.

```vue
<video :src="media('film.mp4')" :poster="media('poster.jpg')" />
```

`media()` is auto-imported in the app. Its path is typed from the folder, so a name that is not there fails the
typecheck, and the address carries the file's content hash, so a changed file never meets an old cached copy.

In development the folder itself is served at the route. In production the module adds the route to the Worker and
serves the bucket there. `NUXT_PUBLIC_HUB_MEDIA_BASE` moves the address, for a deploy whose files live on another
host.

## Syncing the bucket

```sh
hub media --bucket my-files
```

This uploads what is new or changed in the folder and deletes from the bucket what is gone from it, so adding,
replacing, renaming or removing a file is a change to the folder and nothing else. `--local` targets wrangler's
local bucket, and `--folder` and `--prefix` take other names than `media`.

Wrangler cannot list a bucket, so each sync leaves `.manifest.json` under the prefix and the next one reads it. A
file changed in the bucket by hand is therefore not seen, and nothing outside the prefix is ever touched.

The command needs `wrangler` on `PATH`, which `pnpm run` and `pnpm exec` give it. In CI it runs without installing
the app:

```yaml
- run: pnpm --package="github:cela-sage/hub#v0.1.1" --package=wrangler dlx hub media --bucket my-files
  env:
    CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
    CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

Sync before a deploy, so a page never goes live ahead of its files.

## Where things are

| File | What it does |
| --- | --- |
| `module.ts` | The Nuxt module and the types of its options |
| `server/bindings.ts` | Reads the bindings off a Nitro 3 or a Nitro 2 event |
| `server/database.ts`, `server/bucket.ts` | The Drizzle client, and serving an object of the bucket |
| `app/media.ts` | `media()` |
| `media/scan.ts`, `media/sync.ts` | The folder's files with their hashes, and the sync |
| `cli.ts`, `wrangler.ts` | The `hub` command, and the one place that runs wrangler |
| `module.mjs`, `bin/hub.mjs` | The two loaders, three lines each |

Everything is TypeScript. Node does not strip types from a file under `node_modules`, so the package's entry and
its command are two loaders that do nothing but hand over to the TypeScript through `jiti`.

To release, tag the commit, and move the tag in the app's `package.json`.
