/**
 * Env helpers for the Payload CMS. `vercel pull` writes `[SENSITIVE]` for
 * secrets it cannot download; treat that as unset so prerender/build cannot
 * crash or bake the placeholder into the server bundle.
 *
 * Prefer `process.env` so Vercel Function runtime values win over any Vite
 * inlined `import.meta.env` from the GitHub Actions prebuild.
 *
 * | Variable                 | Fallback                    | Use                                |
 * | ------------------------ | --------------------------- | ---------------------------------- |
 * | `PAYLOAD_URL`            | `https://payload.datum.net` | CMS origin the server calls        |
 * | `PAYLOAD_PUBLIC_URL`     | `PAYLOAD_URL`               | Origin for media links in HTML     |
 * | `PAYLOAD_API_KEY`        | `STRAPI_TOKEN`              | Read-only API client key           |
 * | `PAYLOAD_WEBHOOK_SECRET` | `STRAPI_WEBHOOK_SECRET`     | HMAC secret of the Payload webhook |
 * | `PAYLOAD_TIMEOUT`        | `20`                        | Per-request timeout, seconds       |
 *
 * The `STRAPI_*` fallbacks exist because the Payload API key and webhook
 * secret were created with the same values as the Strapi ones, so a deploy
 * keeps working before the env is renamed.
 */
const PULLED_PLACEHOLDER = '[SENSITIVE]';
export const DEFAULT_CMS_URL = 'https://payload.datum.net';
const DEFAULT_TIMEOUT_SECONDS = 20;

function usable(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed === PULLED_PLACEHOLDER) {
    return undefined;
  }
  return trimmed;
}

export function readEnv(name: string): string | undefined {
  return usable(process.env[name]) ?? usable(import.meta.env[name]);
}

/** A valid http(s) origin without a trailing slash, else `fallback`. */
export function cmsOrigin(
  raw: string | undefined = readEnv('PAYLOAD_URL'),
  fallback: string = DEFAULT_CMS_URL,
): string {
  const candidate = raw ?? fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return candidate.replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

/** Browser-reachable CMS origin for media URLs. */
export function cmsPublicOrigin(): string {
  return cmsOrigin(readEnv('PAYLOAD_PUBLIC_URL'), cmsOrigin());
}

export function cmsApiKey(): string | undefined {
  return readEnv('PAYLOAD_API_KEY') ?? readEnv('STRAPI_TOKEN');
}

export function cmsWebhookSecret(): string | undefined {
  return readEnv('PAYLOAD_WEBHOOK_SECRET') ?? readEnv('STRAPI_WEBHOOK_SECRET');
}

export function cmsTimeoutMs(): number {
  const parsed = Number.parseInt(readEnv('PAYLOAD_TIMEOUT') ?? '', 10);
  const seconds =
    Number.isNaN(parsed) || parsed <= 0 ? DEFAULT_TIMEOUT_SECONDS : parsed;
  return seconds * 1000;
}
