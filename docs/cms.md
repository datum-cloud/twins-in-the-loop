# CMS integration (Payload)

How blog posts get from the CMS onto this site, why it is built this way, and the traps worth knowing before you change it.

Posts and topics live in the **Payload CMS** at `https://payload.datum.net` (repo `datum.net-payload`, collections `twins-posts` and `topics`, admin group "Twins in the Loop"). They used to live in Strapi; the content was imported unchanged.

Operational setup (env vars, deploy settings) lives in [vercel.md](./vercel.md). Authoring lives in [content.md](./content.md).

## Architecture

```
Payload CMS ──REST (API key)──► fetchCollection() ──► CacheManager ──► normalizePost() ──► pages
     │                                          (Vercel Runtime Cache, 24h)
     └──signed webhook──► /api/payload-webhook ──► expire tag + drop keys
```

The site is `output: 'server'` on `@astrojs/vercel`. Only `/about` and `/robots.txt` are prerendered; everything else renders per request off the cache. Publishing in the CMS does not require a rebuild.

| Layer                         | File                                |
| ----------------------------- | ----------------------------------- |
| Env (`PAYLOAD_*`, fallbacks)  | `src/lib/cms/env.ts`                |
| Cache drivers and manager     | `src/lib/cms/cache/`                |
| Cache keys, tags, purge       | `src/lib/cms/cache.ts`              |
| REST client + cache wrapper   | `src/lib/cms/client.ts`             |
| Types, queries, normalization | `src/lib/cms/posts.ts`, `topics.ts` |
| Media URL resolution          | `src/lib/cms/media.ts`              |
| Markdown → HTML               | `src/lib/markdown.ts`               |
| Webhook signature and payload | `src/lib/cms/webhook.ts`            |
| Webhook receiver              | `src/pages/api/payload-webhook.ts`  |
| Manual purge                  | `src/pages/api/cms-cache.ts`        |

`src/lib/content.ts` is the MDX seam (site settings, authors). Posts and topics come from `src/lib/cms/posts.ts` and `topics.ts` so prerendered routes like `/about` never import the CMS client.

## Access

Nothing in the CMS is public except media files:

- Posts, topics and every other collection answer **403** to anonymous callers (REST and GraphQL). This site reads them with the read-only API key of an `api-clients` entry, sent as `Authorization: api-clients API-Key <key>` from the server only. An API client sees **published** posts only.
- Media **files** (`/api/media/file/<name>`) are public, because visitors' browsers load covers and body images from there. Listing media (`/api/media`) needs the key.

## Body

The CMS stores the body as Lexical rich text and serves it as markdown in the virtual field `contentMarkdown`. The site renders that markdown with the same `unified` + `rehype-expressive-code` pipeline it used for Strapi, so code blocks render identically. Body images are stored as `/api/media/file/...` paths; `resolveMarkdownMediaUrls` makes them absolute with `PAYLOAD_PUBLIC_URL`.

## Webhook

After a twins post or topic is published, changed, unpublished or deleted, the CMS sends:

```
POST /api/payload-webhook
X-Datum-Timestamp: <unix seconds>
X-Datum-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<raw body>")>

{"event":"document.updated","collection":"twins-posts","id":3,"slug":"birthday-blog","timestamp":"..."}
```

Events: `document.created`, `document.updated`, `document.unpublished`, `document.deleted`. The receiver expires the `twins-posts` tag and drops the list keys and the post's key; on unpublish and delete it also drops the post's fallback copy. Other collections are acknowledged (`200 {"ignored": ...}`) and ignored.

Responses: `401` bad or stale signature (older than 5 minutes), `400` malformed body, `503` no secret configured, `500` purge failed (the CMS retries once).

The CMS side is configured with `TWINS_WEBHOOK_URL` on the Payload workload (see `datum.net-payload/docs/datum-net-integration.md`). The secret is `PAYLOAD_WEBHOOK_SECRET` here (falls back to `STRAPI_WEBHOOK_SECRET`) and the CMS's `TWINS_WEBHOOK_SECRET` (falls back to `DATUM_NET_WEBHOOK_SECRET`).

## Traps

**The fetcher must return `null`, never throw.** `cache.getWithFallback` only reads the last-known-good copy when it sees `null`. A thrown error skips the fallback and surfaces as an empty list. A partial list (a later page failed) is also `null`.

**Media `url` is computed from `filename`.** When narrowing populated media with `populate[media][...]`, request `filename` too, or `url` comes back `null` and every cover disappears.

**The webhook must fail closed.** No secret means `503`, never "accept anything".

**Datum Compute cannot reach the CMS by its public URL.** Instances cannot call Datum's own public edge (hairpin), and `payload.datum.net` is on that edge. A Datum-hosted copy of this site needs `PAYLOAD_URL` set to the CMS's private instance name, which only resolves inside the CMS's own project (`datum-cloud`), so the workload must run there too ([datum-cloud/infra#8794](https://github.com/datum-cloud/infra/issues/8794)). Vercel has no such limit.

**Covers are fetched by the server, body images by the browser.** `PostCover.src` uses `PAYLOAD_URL` because only `<Image>` (its `/_image` endpoint) and `/og/{slug}.jpg` read it, and both fetch on the server. Body images and `og:image` use `PAYLOAD_PUBLIC_URL`. `image.remotePatterns` (`src/lib/cms/mediaHost.ts`) allows exactly the public CMS and the CMS's private instance name, both limited to `/api/media/file/**`; it is fixed at build time, so a different CMS host needs a code change.

**`author` and `type` are compile-time locked; topics are not.** Both must match `src/lib/types.ts`, and a post with an unrecognised value is skipped with a warning. `author` produces `shadow-zac` / `shadow-jacob` Tailwind classes and `type` maps to icon names, so a third author genuinely needs a code change. Topics are fully CMS-driven: chips come from `fetchTopics()`, labelled with `name`, sorted alphabetically.

**Covers need intrinsic dimensions.** Astro's `<Image>` cannot size a remote source without width/height. Payload records them on upload, and `normalizePost` drops a cover that lacks them.

**Vercel Output Directory must be empty.** The adapter emits Build Output API v3 into `.vercel/output`. Setting it to `dist` breaks the deploy.

## Deliberate inheritances

- **CMS HTML is not sanitised.** `src/lib/markdown.ts` uses `allowDangerousHtml` + `rehype-raw` with no `rehype-sanitize`, matching datum.net. Editors are trusted. Adding `rehype-sanitize` is a one-line change.
- **No draft preview.** Drafts stay in the CMS; the API key only ever sees published posts.

## Verifying a change

```bash
npm run lint && npm run check && npm run test
# must pass with CMS env unset: no route may reach the CMS at build time
env -u PAYLOAD_API_KEY -u STRAPI_TOKEN npm run build
```

Webhook, by hand against `npm run dev` (port 7788):

```bash
SECRET=...  # the webhook secret
BODY='{"event":"document.updated","collection":"twins-posts","id":1,"slug":"birthday-blog"}'
TS=$(date +%s)
SIG="sha256=$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')"
curl -X POST localhost:7788/api/payload-webhook \
  -H "content-type: application/json" -H "x-datum-timestamp: $TS" -H "x-datum-signature: $SIG" -d "$BODY"
# -> {"ok":true,"tags":["twins-posts"]}
```

If the API key is wrong, posts vanish while `/about` still works. Look for `[cms] GET /api/twins-posts failed with HTTP 403` in the logs.
