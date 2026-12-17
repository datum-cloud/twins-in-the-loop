# Deploy on Vercel

This site is a **server-rendered Astro 7** build using `@astrojs/vercel`. Blog posts are fetched from the Payload CMS at request time and served through Vercel's Runtime Cache, so publishing in the CMS does not require a rebuild. Only `/about` and `/robots.txt` are prerendered.

Production is `www.twins-in-the-loop.com`. Preview deployments are staging: site-wide `noindex` and no sitemap.

> **Vercel is the only host.** GitHub Pages staging has been removed — Pages is static-only and cannot run the SSR routes or the webhook endpoint. Use Vercel Preview URLs for staging.

Local `npm run build` commands live in the [README](../README.md#build). Copy [`.env.example`](../.env.example) for local overrides.

## One-time project setup

1. Sign in at [vercel.com](https://vercel.com) with the GitHub account that can access this repo.
2. **Add New… → Project** and import `twins-in-the-loop`.
3. Confirm Vercel detected **Astro**. If not, set **Framework Preset** to Astro.
4. Confirm these build settings (Vercel usually infers them from `package-lock.json` and `package.json`):

   | Setting          | Value           |
   | ---------------- | --------------- |
   | Root Directory   | `.` (repo root) |
   | Install Command  | `npm install`   |
   | Build Command    | `npm run build` |
   | Output Directory | _(leave empty)_ |
   | Node.js Version  | `26.x`          |

   Leave **Output Directory** empty. `@astrojs/vercel` emits Build Output API v3 into `.vercel/output`, which Vercel detects automatically. Setting it to `dist` will break the deploy.

   `package.json` requires Node `>=22.12.0`. Set **Settings → General → Node.js Version** to 22.x if the first build fails on an older runtime.

5. Set environment variables (below) **before** the first production deploy.
6. Turn **off** automatic Production deploys from `main` (see [Production from release tags](#production-from-release-tags)). Keep Git Preview deploys for branches and PRs.

Git integration: every push to a non-production branch and every pull request gets a Preview URL. Production should go live only when Release Please publishes a `v*` tag — not on every merge to `main`.

## Environment variables

Set these in **Settings → Environment Variables**, assigning each to the matching Vercel environment.

The `PUBLIC_SITE_ENV` / `SITE` / `BASE_PATH` trio is read at build time. The CMS variables (`PAYLOAD_*`) are read at **request time** by the SSR routes, so changing one takes effect on the next request without a rebuild.

### Production

| Name              | Value                               | Environments |
| ----------------- | ----------------------------------- | ------------ |
| `PUBLIC_SITE_ENV` | `production`                        | Production   |
| `SITE`            | `https://www.twins-in-the-loop.com` | Production   |
| `BASE_PATH`       | `/`                                 | Production   |

`PUBLIC_SITE_ENV=production` allows indexing and emits the sitemap. Per-page `noindex` in MDX still applies.

### Preview (and Development, if you use `vercel dev`)

| Name              | Value                               | Environments         |
| ----------------- | ----------------------------------- | -------------------- |
| `PUBLIC_SITE_ENV` | `staging`                           | Preview, Development |
| `SITE`            | `https://www.twins-in-the-loop.com` | Preview, Development |
| `BASE_PATH`       | `/`                                 | Preview, Development |

Preview is always `noindex`. Keep `BASE_PATH=/` — Vercel serves the site at the hostname root.

### CMS (all environments)

| Name                     | Value                             | Notes                                                                    |
| ------------------------ | --------------------------------- | ------------------------------------------------------------------------ |
| `PAYLOAD_URL`            | `https://payload.datum.net`       | Optional; this is the default                                            |
| `PAYLOAD_PUBLIC_URL`     | same as `PAYLOAD_URL`             | Optional; origin for media links in HTML                                 |
| `PAYLOAD_API_KEY`        | API key of an `api-clients` entry | Read-only. Falls back to `STRAPI_TOKEN` (same value at the switch)       |
| `PAYLOAD_WEBHOOK_SECRET` | long random string                | Must match the CMS webhook secret. Falls back to `STRAPI_WEBHOOK_SECRET` |
| `PAYLOAD_TIMEOUT`        | seconds                           | Optional, default 20                                                     |

The Payload API key and webhook secret were created with the same values as the Strapi token and webhook secret, so an environment that still only has `STRAPI_TOKEN` and `STRAPI_WEBHOOK_SECRET` keeps working. Rename them to the `PAYLOAD_*` names when convenient; `STRAPI_URL` and `STRAPI_ASSETS_URL` are no longer read.

Mark the key and the secret as **Sensitive**. Never prefix them with `PUBLIC_`: that would inline them into client bundles.

If no webhook secret is set, `/api/payload-webhook` and `/api/cms-cache` return **503** and refuse every request, so the cache-purge endpoints are never open.

After changing a build-time variable, **Redeploy** so prerendered pages pick it up.

## Cache invalidation webhook

The CMS calls `https://www.twins-in-the-loop.com/api/payload-webhook` after a twins post or topic changes. It is configured on the Payload workload (`TWINS_WEBHOOK_URL`), not here. Requests are HMAC-signed; see [cms.md](./cms.md#webhook) for the contract and a hand-made test call. A successful call returns `{"ok":true,"tags":["twins-posts"]}`.

## Manual cache purge

Use this when a published edit is still missing after the webhook should have run. `POST /api/cms-cache` expires the `twins-posts` runtime-cache tag and drops the fallback copies. It does not rebuild the site. The next request that misses the cache loads posts from the CMS again.

HTML already stored at the edge can stay stale for up to about 4 minutes: fresh for 60 seconds (`s-maxage`), then stale for 3 minutes (`stale-while-revalidate`) while a background request refreshes it. To check the origin without waiting, open the page with a one-off query string such as `?check=1`.

`npm run dev` must already be running for a local purge. The cache lives in that process, so the script POSTs it instead of building a second cache.

### Local

Dev skips the secret check. The default URL is `http://localhost:7788`.

```bash
npm run cache:clear
npm run cache:clear -- --url http://localhost:7788
```

### Production

`--remote` is required for any host that is not localhost. Without it the script refuses to send the webhook secret (`PAYLOAD_WEBHOOK_SECRET`, else `STRAPI_WEBHOOK_SECRET`). The value must match the Vercel environment variable, the same secret the webhook uses.

```bash
npm run cache:clear -- --url https://www.twins-in-the-loop.com --remote
```

The same call without the script:

```bash
curl -X POST https://www.twins-in-the-loop.com/api/cms-cache \
  -H "Authorization: Bearer $PAYLOAD_WEBHOOK_SECRET"
```

| Status | Body                                                   | Meaning                                |
| ------ | ------------------------------------------------------ | -------------------------------------- |
| 200    | `{"ok":true,"purged":["twins-posts"]}`                 | The `twins-posts` tag was expired      |
| 401    | `{"ok":false,"error":"Unauthorized"}`                  | Secret missing or wrong                |
| 503    | `{"ok":false,"error":"Webhook secret not configured"}` | No webhook secret is set on the server |
| 500    | `{"ok":false,"error":"Internal server error"}`         | The purge failed                       |

## Domain

1. **Settings → Domains** → add `www.twins-in-the-loop.com`.
2. Point DNS as Vercel shows (usually Apex + `www` CNAME, or Datum/Cloud DNS records to Vercel).
3. Set the production domain as the primary. `SITE` must match the canonical origin you want in metadata (`https://www.twins-in-the-loop.com`).

Until the custom domain is attached, Production still works on `*.vercel.app`. Update `SITE` only if that apex URL is what you want in canonicals.

## CLI (optional)

From the repo root, with [Vercel CLI](https://vercel.com/docs/cli) logged in:

```bash
npx vercel login
npx vercel link
npx vercel env pull .env.local
npx vercel          # preview
npx vercel --prod   # production
```

Do not commit `.vercel/` if your team prefers dashboard-only linking; `.env.local` is gitignored.

## Production from release tags

Release Please (`.github/workflows/release-please.yml`) cuts GitHub Releases with tags like `v1.1.0` (`include-v-in-tag: true`). Vercel’s Git connector **cannot** treat those tags as the Production branch. Production-on-tag is a GitHub Action that calls `vercel deploy --prod`.

### Vercel dashboard

1. Stop Git from shipping Production on every merge to `main`. Use **one** of these (A is enough):

   **A — Ignored Build Step (dashboard, keep PR previews)**

   1. Open the project on Vercel.
   2. **Settings → Build and Deployment**.
   3. **Ignored Build Step** → **Only build preview** → Save.

   Git still builds feature branches and pull requests. Pushes to `main` are treated as Production by Git, then skipped. `vercel deploy --prod` from the tag workflow is a CLI deploy and is not skipped.

   **B — `vercel.json` (skip Git deploys for `main` entirely)**

   ```json
   {
     "$schema": "https://openapi.vercel.sh/vercel.json",
     "git": {
       "deploymentEnabled": {
         "main": false
       }
     }
   }
   ```

   Other branches still get Preview deploys. Do **not** set `git.deploymentEnabled` to `false` (boolean) unless you also want to turn off PR previews.

   **C — Dummy production branch (optional extra lock)**

   1. **Settings → Environments → Production**.
   2. **Branch Tracking** → set the production branch to a name that never exists, e.g. `vercel-prod-disabled`.
   3. Save.

   Do **not** use **Auto-assign Custom Production Domains** for this. That still builds Production on `main`; it only delays attaching the domain.

2. Leave **Preview** deploys enabled for branches and pull requests (A and B already do this).
3. Create `VERCEL_TOKEN` on the [Account Tokens](https://vercel.com/account/tokens) page (personal account, not the team switcher). Scope it to the team, then the `twins-in-the-loop` project. Copy the value once (`vcp_…`); Vercel will not show it again.
4. Copy **Team ID** and **Project ID** from the dashboard (or from `.vercel/project.json` after `npx vercel link`):

   | GitHub secret       | Vercel name | Where to copy                                                                                                                       |
   | ------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------- |
   | `VERCEL_ORG_ID`     | Team ID     | Team switcher → **Settings → General** (starts with `team_`). Personal Hobby accounts use **Account Settings → General → User ID**. |
   | `VERCEL_PROJECT_ID` | Project ID  | Project → **Settings → General** (starts with `prj_`)                                                                               |

   Direct Team ID URL: `https://vercel.com/teams/<team-slug>/settings#team-id`

### GitHub secrets

In the repo: **Settings → Secrets and variables → Actions**:

| Secret              | Source                                 |
| ------------------- | -------------------------------------- |
| `VERCEL_TOKEN`      | Vercel access token                    |
| `VERCEL_ORG_ID`     | Team ID (`team_…`) or User ID on Hobby |
| `VERCEL_PROJECT_ID` | Project → Settings → General (`prj_…`) |

### Workflow

[`.github/workflows/deploy-vercel.yml`](../.github/workflows/deploy-vercel.yml) deploys Production. Release Please creates tags with `GITHUB_TOKEN`, which does **not** start other tag workflows, so [`.github/workflows/release-please.yml`](../.github/workflows/release-please.yml) calls this workflow in the same run when a release is created. You can also run **Actions → Deploy Vercel production → Run workflow** (picks the selected branch or tag).

Set the GitHub Actions secrets above first. GitHub creates the `production` Environment on the first run; add required reviewers under **Settings → Environments → production** if you want a manual gate before the deploy job starts.

### Release flow

1. Merge work to `main` → CI + Preview deploys; Release Please opens or updates the release PR.
2. Merge the release PR → Release Please tags `vX.Y.Z` and creates the GitHub Release.
3. The Release Please run calls Deploy Vercel production for that commit.

Merging a content PR to `main` does **not** update `www.twins-in-the-loop.com` until the next release tag.

Do not use a custom Ignored Build Step that tries to detect tags. Git Production deploys are branch pushes (`main`), not tag events. Use option A or B above plus this workflow.

## Check the deploy

1. Open the project in Vercel → **Deployments**.
2. Confirm the latest Production deploy is **Ready**.
3. Open `https://www.twins-in-the-loop.com` (or the production `*.vercel.app` URL).
4. Confirm a Preview deploy from a branch: robots meta is `noindex, nofollow`, and `/sitemap.xml` returns 404.
5. On Production, confirm pages can be indexed (unless a post sets `noindex`) and `/sitemap.xml` lists every post.
6. Confirm posts are coming from the CMS: publish a title change in Payload and reload without redeploying.

An empty post list with a working `/about` usually means the API key is wrong. Check the function logs for `[cms] GET /api/twins-posts failed`.

CSS 404s or missing `/about` usually mean **Output Directory** was set instead of left empty, or **Root Directory** is not the repo root.

## Install failures (`lefthook`)

`package.json` `prepare` runs `lefthook install`. If `npm install` fails on Vercel because git hooks cannot be installed, set **Install Command** to:

```bash
npm ci
```

If it still fails, use:

```bash
npm ci --ignore-scripts
```

Only use `--ignore-scripts` if the default install cannot complete. This project allows `esbuild` scripts in `package.json`; skipping all scripts can break native deps.

## Environments

| Host                                 | Role                       | `PUBLIC_SITE_ENV` | `BASE_PATH` |
| ------------------------------------ | -------------------------- | ----------------- | ----------- |
| Vercel + `www.twins-in-the-loop.com` | Production                 | `production`      | `/`         |
| Vercel Preview URLs                  | Review / staging (noindex) | `staging`         | `/`         |

Do not add Preview URLs in Search Console as properties you want indexed.
