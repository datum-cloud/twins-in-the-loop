# Documentation

Guides for editing Twins in the Loop without changing layout code.

| Guide                                                                          | Use it when you want to                                                     |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| [Edit content](./content.md)                                                   | Add or update posts, About copy, authors, footer, and nav links             |
| [SEO and sharing](./seo-and-sharing.md)                                        | Change titles, descriptions, share images, canonical URLs, and indexability |
| [CMS integration](./cms.md)                                                    | Understand or change how posts are fetched, cached, and invalidated         |
| [Deploy on Vercel](./vercel.md)                                                | Connect the GitHub repo, set env vars, and ship production                  |
| [Datum Compute walkthrough](./datum-compute-walkthrough.md)                    | Build the unikernel image, deploy to Datum Compute, and use the CI workflow |
| [Datum Compute edge 503 investigation](./datum-compute-z6vm2-investigation.md) | Diagnose a workload that is healthy but unreachable through the edge        |

**Blog posts live in the Payload CMS** (`https://payload.datum.net`), not in this repo. Other copy lives in MDX collections under `src/content/`. Do not hardcode page copy in `.astro` files.

After edits, preview locally:

```bash
npm run dev
```

Then confirm with:

```bash
npm run check
npm run build
```
