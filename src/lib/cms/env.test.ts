import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_CMS_URL,
  cmsApiKey,
  cmsOrigin,
  cmsTimeoutMs,
  cmsWebhookSecret,
  readEnv,
} from './env';

describe('cmsOrigin', () => {
  it('keeps a valid http(s) origin without the trailing slash', () => {
    expect(cmsOrigin('https://cms.example.com')).toBe(
      'https://cms.example.com',
    );
    expect(cmsOrigin('https://cms.example.com/')).toBe(
      'https://cms.example.com',
    );
  });

  it('falls back when vercel pull left a [SENSITIVE] placeholder', () => {
    expect(cmsOrigin('[SENSITIVE]')).toBe(DEFAULT_CMS_URL);
  });

  it('falls back for empty or non-url values', () => {
    expect(cmsOrigin('')).toBe(DEFAULT_CMS_URL);
    expect(cmsOrigin('/')).toBe(DEFAULT_CMS_URL);
    expect(cmsOrigin('not-a-url')).toBe(DEFAULT_CMS_URL);
    expect(cmsOrigin('ftp://cms.example.com')).toBe(DEFAULT_CMS_URL);
  });
});

describe('env readers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('skips [SENSITIVE] and empty process.env values', () => {
    vi.stubEnv('PAYLOAD_URL', '[SENSITIVE]');
    expect(readEnv('PAYLOAD_URL')).toBeUndefined();
  });

  it('prefers the PAYLOAD_* names and falls back to the Strapi ones', () => {
    vi.stubEnv('PAYLOAD_API_KEY', '');
    vi.stubEnv('STRAPI_TOKEN', 'legacy-key');
    expect(cmsApiKey()).toBe('legacy-key');
    vi.stubEnv('PAYLOAD_API_KEY', 'new-key');
    expect(cmsApiKey()).toBe('new-key');

    vi.stubEnv('PAYLOAD_WEBHOOK_SECRET', '');
    vi.stubEnv('STRAPI_WEBHOOK_SECRET', 'legacy-secret');
    expect(cmsWebhookSecret()).toBe('legacy-secret');
  });

  it('reads the timeout in seconds with a default of 20', () => {
    vi.stubEnv('PAYLOAD_TIMEOUT', '');
    expect(cmsTimeoutMs()).toBe(20_000);
    vi.stubEnv('PAYLOAD_TIMEOUT', '5');
    expect(cmsTimeoutMs()).toBe(5_000);
    vi.stubEnv('PAYLOAD_TIMEOUT', '-1');
    expect(cmsTimeoutMs()).toBe(20_000);
  });
});
