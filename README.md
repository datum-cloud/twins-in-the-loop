# Twins in the Loop

Editorial website for Datum co-founders Zac and Jacob Smith.

## Stack

- Astro 7
- Tailwind CSS 4
- MDX content collections
- npm, on Node 26

## Develop

```bash
npm install
cp .env.example .env
npm run dev
```

`.env` is gitignored. `.env.example` lists the build-time variables.

## Build

`npm run build` is the same command for both environments. The difference is the env at build time.

| Variable          | Production                               | Staging                                                               |
| ----------------- | ---------------------------------------- | --------------------------------------------------------------------- |
| `PUBLIC_SITE_ENV` | `production`                             | `staging` (or anything except `production`)                           |
| Search            | Pages can be indexed; sitemap is emitted | Site-wide `noindex, nofollow`; `robots.txt` disallows `/`; no sitemap |
| `SITE`            | `https://www.twins-in-the-loop.com`      | `https://www.twins-in-the-loop.com`                                   |
| `BASE_PATH`       | `/`                                      | `/`                                                                   |

Production (live domain):

```bash
PUBLIC_SITE_ENV=production SITE=https://www.twins-in-the-loop.com BASE_PATH=/ npm run build
```

Staging (noindex — useful to inspect robots tags):

```bash
PUBLIC_SITE_ENV=staging SITE=https://www.twins-in-the-loop.com BASE_PATH=/ npm run build
```

Or copy `.env.example` to `.env`. [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) runs a production-shaped check; [`.github/workflows/deploy-vercel.yml`](./.github/workflows/deploy-vercel.yml) ships production on a release tag. Staging is a Vercel Preview URL — see [docs/vercel.md](./docs/vercel.md).

The CMS variables (`PAYLOAD_*`) are read at request time, not build time. A build succeeds without them.

## CMS

Blog posts and topics come from the Payload CMS at `https://payload.datum.net` (read with a read-only API key). Publishing does not rebuild the site: the CMS sends a signed webhook to `/api/payload-webhook`, which purges the runtime cache, and the next request refills it. Details: [docs/cms.md](./docs/cms.md).

To drop the runtime cache by hand (with `npm run dev` already running for a local purge):

```bash
npm run cache:clear
npm run cache:clear -- --url https://www.twins-in-the-loop.com --remote
```

Details: [docs/vercel.md](./docs/vercel.md#manual-cache-purge).

## Checks

```bash
npm run lint
npm run check
npm run test
npm run build
```

Blog posts come from the Payload CMS; see [docs/cms.md](./docs/cms.md). Other page copy lives in `src/content` and should be edited there, not in Astro layouts. (`src/content/posts/` is kept as reference only; no route reads it.)

See [docs/](./docs/README.md) for how to add posts, change About/authors/footer copy, update SEO, and [deploy production on Vercel](./docs/vercel.md).

Alliance No.1 is the UI font. DejaVu Sans Mono is used for author tags (`public/fonts/DejaVuSansMono-*.woff`).
