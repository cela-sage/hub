# @cela/hub

Cloudflare for a Nuxt app, in one module: the D1 database through Drizzle, an R2 bucket served with partial
downloads, media files with typed paths, a command that makes a bucket match a folder, and a Preview of every pull
request.

It is built and tested on Nuxt 5 with Nitro 3. The bindings reader also accepts Nitro 2's event, but nothing else
has run on Nitro 2 yet.

## Install

```sh
pnpm add https://github.com/cela-sage/hub/releases/download/v0.4.0/cela-hub-0.4.0.tgz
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
serves the bucket there. The first visitor near a Cloudflare location gets the file from the bucket, and everyone after
them gets a copy that Cloudflare keeps in that location, whole or in parts. The response header `cf-cache-status: HIT`
tells the copy from the bucket. An address without the hash always comes from the bucket.

`NUXT_PUBLIC_HUB_MEDIA_BASE` moves the address, for a deploy whose files live on another host.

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
- run: pnpm --package="https://github.com/cela-sage/hub/releases/download/v0.4.0/cela-hub-0.4.0.tgz" --package=wrangler dlx hub media --bucket my-files
  env:
    CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
    CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

Sync before a deploy, so a page never goes live ahead of its files.

## Pull request Previews

Every pull request can get its own copy of the Worker, a Cloudflare Preview at an address of its own, linked from a
comment on the pull request. Each push publishes the new commit's Preview and deletes the one before, and closing the
pull request deletes the last, so a pull request has one live Preview and the comment always links it.

A reusable workflow does all of it. In the app's repository, as `.github/workflows/preview.yml`:

```yaml
name: Preview

on:
  pull_request:
    types: [opened, synchronize, reopened, closed]

permissions:
  contents: read
  pull-requests: write

jobs:
  preview:
    uses: cela-sage/hub/.github/workflows/preview.yml@v0.4.0
    with:
      build: pnpm build
      title: Preview
    secrets: inherit
```

The workflow installs the app, runs `build`, then runs `hub preview`, so the app needs `@cela/hub` at the version of
the workflow's tag, and `wrangler`, among its dependencies. A pull request from a fork gets no secrets, so it gets no
Preview.

The repository's secrets come from one command, run in the app's checkout:

```sh
hub secrets
```

It sends `CLOUDFLARE_API_TOKEN` from the shell, and the checkout's `.env` as `PREVIEW_ENV_FILE`, which the workflow
writes back to `.env` before the build, so a Preview builds with the values the local build reads. It needs `gh`,
signed in, and `--repo` names another repository than the checkout's. One Cloudflare token serves every repository,
so it is made once and kept in the shell: *Workers Scripts: Edit* and *D1: Edit* on the account, and *Workers Routes:
Edit* on the zone of a custom domain. When it needs another permission, edit the token in Cloudflare: its value stays
the same, so no repository needs it again. Wrangler finds the account from the token, and `CLOUDFLARE_ACCOUNT_ID`,
sent too when the shell has it, is needed only for a token that reaches more than one account.

A Preview takes nothing from production, so the Worker's wrangler configuration says where Previews answer and what
they bind to:

```jsonc
{
  "routes": [{ "pattern": "app.example.com", "custom_domain": true, "previews_enabled": true }],
  "preview_urls": false,
  "previews": {
    "d1_databases": [{ "binding": "DB", "database_name": "app-preview", "database_id": "<id>" }],
  },
}
```

A Preview is named after its commit's short hash, so the Preview of `abc1234` answers at `abc1234.app.example.com`.
Cloudflare turns `previews_enabled` on when production deploys that configuration, and Previews published before then
have no address there. A database bound to Previews needs the app's migrations too: set the top-level binding's
`preview_database_id` to the same database, and add `wrangler d1 migrations apply <name> --remote --preview` to
`build`.

`hub preview` reads the pull request from the GitHub Actions event, so it runs in a workflow and nowhere else.
`--title` names the Preview in the comment, and two Workers in one repository keep a comment each by their titles.

## Where things are

| File | What it does |
| --- | --- |
| `module.ts` | The Nuxt module and the types of its options |
| `server/bindings.ts` | Reads the bindings off a Nitro 3 or a Nitro 2 event |
| `server/database.ts`, `server/bucket.ts` | The Drizzle client, and serving an object of the bucket |
| `server/nearby.ts` | Keeps a copy of a media file in Cloudflare's cache, near its visitors |
| `app/media.ts` | `media()` |
| `media/scan.ts`, `media/sync.ts` | The folder's files with their hashes, and the sync |
| `preview/github.ts`, `preview/worker.ts`, `preview/sync.ts` | The pull request's event and comment, the Worker's Previews, and the step that keeps one Preview per pull request |
| `preview/secrets.ts` | `hub secrets`, which sends a repository the token and the `.env` that its Previews need |
| `cli.ts`, `wrangler.ts` | The `hub` command, and the one place that runs wrangler |
| `.github/workflows/preview.yml` | The reusable workflow that publishes and removes a pull request's Preview |
| `scripts/build.ts` | The build |
| `scripts/release.ts`, `.github/workflows/release.yml` | The job that publishes a new version, and the check of what a pull request would publish |

Everything in the repository is TypeScript. Node does not strip types from a file under `node_modules`, so
`pnpm pack` first compiles the files that Node loads, the module and the command, into `dist/`, which is never
committed. The files under `app/` and `server/` ship as they are, because the app's bundler compiles them.

A merge into `main` with a new version in `package.json` publishes it: the Release workflow packs the library, tags the
commit and attaches the package to a GitHub release, and an app installs that file. A pull request that changes what the
library ships and keeps a version that is already out gets a red check, and one that changes only the rest publishes
nothing.
