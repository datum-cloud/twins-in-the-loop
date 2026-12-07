# Edit content

**Blog posts live in the Payload CMS** (`https://payload.datum.net/admin`, group **Twins in the Loop**), not in this repo. Everything else is still MDX in `src/content/`.

| Content | Where                           | What it drives                                     |
| ------- | ------------------------------- | -------------------------------------------------- |
| Posts   | Payload → **Twins posts**       | Article pages at `/{slug}`, homepage, RSS, sitemap |
| Topics  | Payload → **Topics**            | Homepage filter chips                              |
| Pages   | `src/content/pages/*.mdx`       | Static pages. `about.mdx` is `/about`              |
| Authors | `src/content/authors/*.mdx`     | About cards and article bylines                    |
| Site    | `src/content/site/settings.mdx` | Homepage SEO, footer, socials, default share image |

> `src/content/posts/*.mdx` is kept as **reference only**. No route reads it — editing those files changes nothing on the site.

Allowed field values for the MDX collections are enforced in `src/content.config.ts`. Invalid frontmatter fails `npm run check` and `npm run build`.

## Add a blog post

1. In Payload, create a **Twins post**.
2. The **slug** is the URL: `my-post-slug` becomes `https://www.twins-in-the-loop.com/my-post-slug`.
3. Write the body in a **Rich text** block under `blocks`. Markdown is supported, including fenced code blocks.
4. Attach a **cover** image and pick one or more **topics**.
5. **Publish**. The site picks it up within about a minute — no rebuild and no deploy.

Two values must match the site's code, which is compile-time locked in `src/lib/types.ts`:

- `author` — `zac` or `jacob`
- `type` — `post`, `musing`, `video`, or `podcast`

A post with an unrecognised `author` or `type` is **skipped entirely** and will not appear on the site. Each drives styling that has to exist in code (author colours, content-type icons), so adding a third author or a new content type needs a developer.

## Add a topic

Create a **Topic** in Payload. That's all — no code change and no redeploy. The filter chips on the homepage are built from the Topic collection, labelled with the topic's `name`, and sorted alphabetically. Assign it to posts from the post's `topics` field.

A topic with no posts still shows a chip that filters everything out, so delete unused ones.

A cover only renders if the CMS knows its width and height, which it records automatically on upload. Posts without a cover show a solid panel on the homepage instead, and `/og/{slug}.jpg` returns 404 so the share card falls back to `/images/og-news.jpg`. The article page does not show the cover.

### If a published change doesn't appear

The site caches CMS responses for 24 hours and relies on a webhook to purge that cache on publish. If an edit isn't showing up, check the webhook first, then purge by hand. See [vercel.md](./vercel.md#cache-invalidation-webhook) and [Manual cache purge](./vercel.md#manual-cache-purge).

```yaml
---
title: "Arm's Next Chapter: What Custom Silicon Means for Cloud-Native Apps"
description: 'Custom silicon is reshaping how cloud-native apps are built, deployed, and priced.'
published: 2026-08-28
updated: 2026-09-01
author: jacob
type: post
topics:
  - hardware
featured: false
draft: false
cover: ../../assets/covers/arms-next-chapter.png
tldr: 'Custom silicon is moving from a hyperscaler advantage to a default assumption for cloud-native teams.'
---
```

Body copy goes under that frontmatter. Headings, lists, images, and fenced code blocks all work.

`about` is reserved. Do not name a post `about.mdx`.

Written posts can omit `embedUrl` and `og`. Video and podcast entries should set `type`, `embedUrl`, and usually `og` so the share card matches the cover. Use `tldr` only when the sidebar needs different copy than `description`.

### Post fields

| Field         | Required                                    | Effect                                                                                                                                                                                                                   |
| ------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`       | Yes                                         | Article H1, RSS title, Web Share title. Browser tab unless the CMS `seo.metaTitle` is set. Also `og:title` unless `og.title` is set                                                                                      |
| `description` | No                                          | RSS and `llms.txt` description, homepage card teaser, and social description unless `og.description` is set. Meta description unless the CMS `seo.metaDescription` is set. Also fills the TL;DR box if `tldr` is omitted |
| `published`   | Yes                                         | Sort order, card date, article date, RSS `pubDate`. Use `YYYY-MM-DD`                                                                                                                                                     |
| `updated`     | No                                          | Optional last-updated date (`YYYY-MM-DD`)                                                                                                                                                                                |
| `author`      | Yes                                         | `zac` or `jacob`. Colors, tags, About lookup, author filter                                                                                                                                                              |
| `type`        | Yes                                         | `post`, `musing`, `video`, or `podcast`. Sets the icon on cards                                                                                                                                                          |
| `topics`      | Yes                                         | One or more of `ai`, `data-centers`, `infrastructure`, `hardware`. Powers homepage topic chips                                                                                                                           |
| `featured`    | No                                          | Stored on the post. Homepage shows every published post as a thumbnail card, newest first                                                                                                                                |
| `draft`       | No                                          | Default `false`. `true` hides the post from production builds. Drafts still show in `npm run dev`                                                                                                                        |
| `cover`       | No                                          | Homepage card image and podcast episode art. Not shown on the article page. Share image is the framed `/og/{slug}.jpg` unless `og.image` is set. Posts without a cover use `/images/og-news.jpg`                         |
| `tldr`        | No                                          | Sidebar TL;DR on the article page. Falls back to `description`                                                                                                                                                           |
| `embedUrl`    | No                                          | Video/podcast URL (`https://…`). Required in practice for `type: video` or `podcast`. Rendered as a player — see [Video and podcast players](#video-and-podcast-players)                                                 |
| SEO fields    | See [SEO and sharing](./seo-and-sharing.md) | Nested `og` (`title`, `description`, `image`, `type`), plus `canonical`, `noindex`, `keywords`                                                                                                                           |

### Content type icons

| `type`    | Icon     |
| --------- | -------- |
| `post`    | Notepad  |
| `musing`  | Quote    |
| `video`   | Play     |
| `podcast` | Waveform |

### How each type reads on its page

All four types share the article layout. `type` changes three things:

| `type`    | Above the title | Sidebar                 | Media                                   | Follow-on list |
| --------- | --------------- | ----------------------- | --------------------------------------- | -------------- |
| `post`    | Date only       | TL;DR                   | None                                    | More articles  |
| `musing`  | Date + Musing   | Pull-quote (“In short”) | None                                    | More musings   |
| `video`   | Date + Video    | TL;DR                   | Player from `embedUrl`                  | More videos    |
| `podcast` | Date + Podcast  | TL;DR                   | Cover beside the player from `embedUrl` | More episodes  |

The follow-on list leads with posts of the same type and then fills up to four from everything else.

### Video and podcast players

`embedUrl` becomes a player on the article page. Only these hosts are embedded:

| Paste a link from                                    | You get                        |
| ---------------------------------------------------- | ------------------------------ |
| YouTube (`watch`, `youtu.be`, `shorts`, `live`)      | 16:9 cookieless YouTube player |
| Vimeo                                                | 16:9 Vimeo player              |
| Spotify (episode, show, playlist, album, track)      | Compact Spotify player         |
| Apple Podcasts                                       | Compact Apple player           |
| A direct audio file (`.mp3`, `.m4a`, `.ogg`, `.wav`) | Browser audio controls         |

Any other host gets a “Watch on …” / “Listen on …” button instead of an iframe, with the cover still shown. A post with no `embedUrl` falls back to its cover, so nothing breaks while an episode is being prepared.

When a player renders, the cover is not repeated above it on video pages — the player already shows the poster frame. Podcast pages show the cover as square episode art next to the player.

### Homepage placement

Every published post is a thumbnail card in one grid, newest first. Author does not split the grid into columns.

- Topic chips filter by `topics`. Author dropdown filters by `author`. Query params: `?topic=ai`, `?author=zac`.

### Edit or unpublish a post

- Edit the `.mdx` file and save. Dev server hot-reloads.
- To change the URL, rename the file. Old URLs 404 unless you add a redirect later.
- To unpublish in production, set `draft: true`. To remove it, delete the file.

## Edit the About page

File: `src/content/pages/about.mdx`.

| Field         | Required | Effect                                                                                                                                                                                                            |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | Yes      | Browser tab and share title (`About this blog · Twins in the Loop`)                                                                                                                                               |
| `description` | No       | Meta description (falls back to the site description), RSS and `llms.txt` description, homepage card teaser, and social description unless `og.description` is set. Also fills the TL;DR box if `tldr` is omitted |
| `heading`     | Yes      | Large title in the dark hero                                                                                                                                                                                      |
| Body          | Yes      | Intro paragraphs under the hero                                                                                                                                                                                   |

Author cards come from `src/content/authors/`, not from this file. SEO extras are in [SEO and sharing](./seo-and-sharing.md).

## Edit authors

Files: `src/content/authors/zac.mdx` and `src/content/authors/jacob.mdx`.

The filename (`zac`, `jacob`) must match `author` on posts.

```yaml
---
title: Zac Smith
description: Co-founder of Datum. Infrastructure obsessive and one half of Twins in the Loop.
name: Zac Smith
role: Co-founder of Datum. Infrastructure obsessive and one half of Twins in the Loop.
photo: ../../assets/authors/zac.jpg
linkedin: https://www.linkedin.com/in/zacsmith
email: zac@datum.net
---
```

| Field                   | Effect                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| `name`                  | About card heading, article byline                                   |
| `role`                  | About card subtitle, article byline                                  |
| `photo`                 | About card and article avatar. Store files in `src/assets/authors/`  |
| `linkedin`              | About “LinkedIn” button                                              |
| `email`                 | About “Email” button (`mailto:`)                                     |
| `title` / `description` | Author SEO fields (reserved; authors are not standalone pages today) |

Zac is green, Jacob is purple. Those colors are coded to the ids `zac` and `jacob`. Adding a third author needs a code change in `src/lib/types.ts` and the UI — do not invent a new id in MDX alone.

## Edit site-wide chrome

File: `src/content/site/settings.mdx`.

| Field            | Effect                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| `title`          | Site name. Homepage document title. Suffix on other pages (`Page · Twins in the Loop`)                            |
| `description`    | Homepage meta/share description. RSS channel description                                                          |
| `tagline`        | Stored for the site; the hero wordmark is the logo component                                                      |
| `footerBlurb`    | Footer paragraph (the layout appends “Learn more”)                                                                |
| `subscribeBlurb` | Newsletter line shown to the left of “Stay in the loop”                                                           |
| `subscribeUrl`   | Footer “Stay in the loop” button                                                                                  |
| `datumUrl`       | Header and footer Datum.net links                                                                                 |
| `copyright`      | Footer `© {year} {copyright}`                                                                                     |
| `defaultOgImage` | Fallback share image for non-article pages without `og.image`. Path from `public/`, e.g. `/images/og-default.jpg` |
| `socials`        | Footer icons. `name` must be `github`, `discord`, `youtube`, `linkedin`, or `x`                                   |

```yaml
socials:
  - name: github
    href: https://github.com/datum-cloud
```

Replace `public/images/og-default.jpg` to change the homepage and About social card. Replace `public/images/og-news.jpg` to change the default article social card.

## Images and icons

| Asset             | Location                                                                        | How to change                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Post covers       | `src/assets/covers/`                                                            | Add the file, then set `cover:` in the post. Share cards overlay `frame.png` automatically                      |
| OG frame          | `src/assets/covers/frame.png`                                                   | Brand bar composited over article covers at `/og/{slug}.jpg`                                                    |
| Author photos     | `src/assets/authors/`                                                           | Replace the file or point `photo:` at a new one                                                                 |
| Homepage OG image | `public/images/og-default.jpg`                                                  | Replace the file, or point `defaultOgImage` / `og.image` at another file in `public/`                           |
| Article OG image  | `/og/{slug}.jpg` (generated) or `public/images/og-news.jpg`                     | Framed from `cover` + `frame.png`. Override with `og.image`, or replace `og-news.jpg` for posts without a cover |
| Favicon           | `public/favicon.ico`, `public/favicon-32x32.png`, `public/apple-touch-icon.png` | Replace those files. Source pack is `src/assets/favicons/`                                                      |
| UI icons          | `public/icons/`                                                                 | Used by the `Icon` component. Do not inline new SVGs in pages                                                   |

Cover paths in posts are relative to the MDX file:

```yaml
cover: ../../assets/covers/my-cover.png
```

Share-image paths (`og.image`, `defaultOgImage`) can be a content image or a public URL:

```yaml
og:
  image: ../../assets/covers/my-cover.png
# or
og:
  image: /images/og-default.jpg
defaultOgImage: /images/og-default.jpg
```

## What you cannot change from MDX alone

These need a developer change (schema + UI):

- New authors besides `zac` / `jacob`
- New topics besides `ai`, `data-centers`, `infrastructure`, `hardware`
- New content types besides `post`, `musing`, `video`, `podcast`
- Header nav labels and the Blog / About / Stay in the loop structure
- Logo artwork (`src/assets/logo/`)
- Site origin (`site` in `astro.config.mjs`, currently `https://www.twins-in-the-loop.com`)

## Preview checklist

1. `npm run dev` and open the URL.
2. Homepage: card vs list, topic chip, author filter.
3. Article: hero, TL;DR, body, related list, share buttons.
4. About: heading, intro, both author cards.
5. `npm run check` and `npm run build` before you commit.
