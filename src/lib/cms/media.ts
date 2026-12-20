import { cmsOrigin, cmsPublicOrigin } from './env';

function absolute(url: string, origin: string): string {
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

/**
 * Payload returns media as paths on its own origin (`/api/media/file/<name>`).
 * Make them absolute with the public CMS origin; absolute URLs pass through.
 */
export function cmsMediaUrl(
  url: string | null | undefined,
): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  return absolute(url, cmsPublicOrigin());
}

/**
 * The same, on the origin the server calls (`PAYLOAD_URL`), for images the
 * server fetches itself: `<Image>` optimisation and the OG card. On Datum
 * Compute that is the CMS's private name; browsers never see it directly.
 */
export function cmsServerMediaUrl(
  url: string | null | undefined,
): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  return absolute(url, cmsOrigin());
}

/**
 * Rewrite relative `/api/media/file/...` links and images in a markdown body
 * to absolute URLs. Payload stores body images that way.
 */
export function resolveMarkdownMediaUrls(markdown: string): string {
  if (!markdown) return markdown;
  return markdown.replace(
    /\]\(\/api\/media\/file\//g,
    `](${cmsPublicOrigin()}/api/media/file/`,
  );
}
