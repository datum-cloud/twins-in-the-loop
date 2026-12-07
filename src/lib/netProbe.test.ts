import { describe, expect, it } from 'vitest';

import {
  type ProbeResult,
  describeError,
  probeTargets,
  publicOrigin,
  reachable,
} from './netProbe';

describe('probeTargets', () => {
  it('covers the Datum edge, private names in both projects and the internet', () => {
    const groups = new Set(probeTargets().map((t) => t.group));
    expect(groups).toEqual(
      new Set([
        'datum-edge',
        'private-self',
        'private-datum-cloud',
        'private-z6vm2',
        'outside-datum',
      ]),
    );
  });

  it('adds the own public URL only on a datumproxy.net host', () => {
    const own = (origin?: string) =>
      probeTargets(origin).some((t) => t.label.startsWith('This preview'));
    expect(own('https://send-penalty-cht7q.datumproxy.net')).toBe(true);
    expect(own('https://evil.example')).toBe(false);
    expect(own(undefined)).toBe(false);
  });

  it('uses only http(s) URLs', () => {
    for (const t of probeTargets('https://x.datumproxy.net')) {
      expect(['http:', 'https:']).toContain(new URL(t.url).protocol);
    }
  });
});

describe('reachable', () => {
  const base: Omit<ProbeResult, 'http'> = {
    group: 'outside-datum',
    label: 'x',
    url: 'https://example.com/',
    dns: { ok: true, ms: 1 },
    tcp: [],
  };

  it('counts any HTTP answer, including 401, as reachable', () => {
    expect(
      reachable({
        ...base,
        http: { ok: true, status: 401, ms: 1 },
      }),
    ).toBe(true);
    expect(
      reachable({
        ...base,
        http: { ok: false, ms: 1, error: 'TimeoutError' },
      }),
    ).toBe(false);
  });
});

describe('describeError', () => {
  it('prefers string codes and falls back to the name', () => {
    expect(describeError({ cause: { code: 'ENOTFOUND' } })).toBe('ENOTFOUND');
    expect(describeError({ code: 'ENETUNREACH' })).toBe('ENETUNREACH');
    expect(describeError(new DOMException('t', 'TimeoutError'))).toBe(
      'TimeoutError',
    );
  });
});

describe('publicOrigin', () => {
  const url = new URL('http://[::1]:4321/diag');
  it('uses X-Forwarded-Host behind the edge', () => {
    const request = new Request(url, {
      headers: { 'x-forwarded-host': 'send-penalty-cht7q.datumproxy.net' },
    });
    expect(publicOrigin(request, url)).toBe(
      'https://send-penalty-cht7q.datumproxy.net',
    );
  });
  it('ignores a malformed header', () => {
    const request = new Request(url, {
      headers: { 'x-forwarded-host': 'evil.example/path' },
    });
    expect(publicOrigin(request, url)).toBe(url.origin);
  });
});
