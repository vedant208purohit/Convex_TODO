# @joshidhruv/pos-api

Typed Convex API for the DEFX POS **store backend**. Generated from
`pos-default/convex` — the only backend that is deployed to store Convex
projects. pos-user and defx-pos-mobile import this package instead of keeping
their own copy of `convex/schema.ts` or `convex/_generated`.

## Use it

```ts
import { api, type Id, type Doc } from "@joshidhruv/pos-api";

const requestAssistance = useMutation(api.organizationTables.requestTableAssistance);
```

- `api` is Convex's `anyApi` at runtime, so the package adds almost nothing to
  the bundle. All the value is in the types: a renamed or removed function, or
  a wrong argument, fails `tsc` in the app instead of failing in a store.
- `Id`, `Doc`, `DataModel`, `TableNames` are the store schema types.
- Only public functions are exposed; `internal` is not exported.
- Needs `convex` (>= 1.44) as a peer dependency and `skipLibCheck: true`.
- JS-only clients (mobile) can read `@joshidhruv/pos-api/manifest.json`, which
  lists every public function as `"module:name": "query" | "mutation" | "action"`,
  to check their calls in CI.

## Install (GitHub Packages)

Add an `.npmrc` next to `package.json`:

```
@joshidhruv:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

`NODE_AUTH_TOKEN` is a GitHub token with `read:packages` (CI, Cloudflare
builds, EAS builds) or `write:packages` (publishing from Jenkins).

## Build and publish (in pos-default)

```
npm run pos-api:build     # writes packages/pos-api/dist and manifest.json
npm run pos-api:publish   # build + npm publish to GitHub Packages
```

The build fails if `convex/_generated/api.d.ts` is missing a module (run
`npx convex dev --once` and commit) or if `tsc` cannot emit declarations.

Bump `version` in `packages/pos-api/package.json` whenever a backend change
adds, removes or changes a public function or table, and publish it in the
same Jenkins job that runs `scripts/deploy-all-stores.mjs`. Consumers then
upgrade the package in a normal PR, so drift shows up as a version diff.
