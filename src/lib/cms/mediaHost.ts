/**
 * Remote image sources Astro's `<Image>` may fetch, for `image.remotePatterns`
 * in `astro.config.mjs`. That file is evaluated before Astro loads `.env`, and
 * on Datum Compute the CMS env arrives only at runtime, so the hosts are fixed
 * here rather than read from env.
 *
 * - The public CMS (Vercel, local dev).
 * - The CMS's private instance name. A Datum Compute instance cannot reach the
 *   public edge (hairpin), so there `PAYLOAD_URL` is this name and covers are
 *   fetched from it. Exact host, port and path keep the image endpoint from
 *   being used to reach any other private service.
 */
export const PUBLIC_MEDIA_HOST = 'payload.datum.net';
export const PRIVATE_MEDIA_HOST =
  'datum-net-payload-default-us-central-1-0.instances.datum.internal';

export function cmsImageRemotePatterns() {
  const pathname = '/api/media/file/**';
  return [
    { protocol: 'https', hostname: PUBLIC_MEDIA_HOST, pathname },
    { protocol: 'http', hostname: PRIVATE_MEDIA_HOST, port: '3000', pathname },
  ];
}
