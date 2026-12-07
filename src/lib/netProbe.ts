import { lookup } from 'node:dns/promises';
import { connect } from 'node:net';
import { hostname } from 'node:os';

/**
 * Outbound connectivity probes for `/diag` and `/api/diag`. Every target is
 * fixed here (no user input), so the page cannot be used to reach anything
 * else. Each probe resolves the name, opens a TCP connection to every address,
 * then makes one HTTP request.
 */

export const PROBE_TIMEOUT_MS = 5000;

export type TargetGroup =
  | 'datum-edge'
  | 'private-self'
  | 'private-datum-cloud'
  | 'private-z6vm2'
  | 'outside-datum';

export interface ProbeTarget {
  group: TargetGroup;
  label: string;
  url: string;
}

export interface TcpResult {
  address: string;
  family: number;
  ok: boolean;
  ms: number;
  error?: string;
}

export interface ProbeResult extends ProbeTarget {
  dns: { ok: boolean; ms: number; error?: string };
  tcp: TcpResult[];
  http: { ok: boolean; status?: number; ms: number; error?: string };
}

export const GROUP_LABELS: Record<TargetGroup, string> = {
  'datum-edge': "Datum's public edge (from inside Datum)",
  'private-self': 'Private network, this instance',
  'private-datum-cloud': 'Private name in project datum-cloud (Payload CMS)',
  'private-z6vm2':
    'Private name in project-z6vm2 (twins-in-the-loop production)',
  'outside-datum': 'Outside Datum (internet)',
};

/** The instance's own private name, e.g. `<workload>-default-us-central-1-0`. */
export function instanceName(): string {
  return hostname();
}

export function probeTargets(publicOrigin?: string): ProbeTarget[] {
  const self = instanceName();
  const targets: ProbeTarget[] = [
    {
      group: 'datum-edge',
      label: 'Payload CMS (public URL)',
      url: 'https://payload.datum.net/healthz',
    },
    {
      group: 'datum-edge',
      label: 'datum.net',
      url: 'https://www.datum.net/',
    },
  ];
  if (publicOrigin?.endsWith('.datumproxy.net')) {
    targets.push({
      group: 'datum-edge',
      label: 'This preview, through its own public URL',
      url: `${publicOrigin}/robots.txt`,
    });
  }
  targets.push(
    {
      group: 'private-self',
      label: 'This instance, by private name',
      url: `http://${self}.instances.datum.internal:4321/robots.txt`,
    },
    {
      group: 'private-z6vm2',
      label: 'twins-in-the-loop-gp, by private name',
      url: 'http://twins-in-the-loop-gp-default-us-central-1-0.instances.datum.internal:4321/robots.txt',
    },
    {
      group: 'private-datum-cloud',
      label: 'Payload CMS, by private name',
      url: 'http://datum-net-payload-default-us-central-1-0.instances.datum.internal:3000/healthz',
    },
    {
      group: 'outside-datum',
      label: 'example.com',
      url: 'https://example.com/',
    },
    {
      group: 'outside-datum',
      label: 'Cloudflare',
      url: 'https://www.cloudflare.com/cdn-cgi/trace',
    },
    {
      group: 'outside-datum',
      label: 'GitHub API',
      url: 'https://api.github.com/zen',
    },
  );
  return targets;
}

/** A readable reason: a system code such as ETIMEDOUT, else the error name. */
export function describeError(error: unknown): string {
  const e = error as Error & { code?: unknown; cause?: { code?: unknown } };
  // DOMExceptions (TimeoutError, AbortError) carry a numeric legacy `code`.
  if (typeof e.cause?.code === 'string') return e.cause.code;
  if (typeof e.code === 'string') return e.code;
  return e.name || 'Error';
}

/**
 * The public origin the visitor used. Behind the Datum edge the request URL
 * carries the instance's own host, so prefer `X-Forwarded-Host`.
 */
export function publicOrigin(request: Request, url: URL): string {
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  return host && /^[a-z0-9.-]+$/i.test(host) ? `https://${host}` : url.origin;
}

// dns.lookup has no timeout of its own; a hung resolver would hold the page.
function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(Object.assign(new Error(label), { code: 'TIMEOUT' })),
        PROBE_TIMEOUT_MS,
      ),
    ),
  ]);
}

function tcpConnect(
  address: string,
  family: number,
  port: number,
): Promise<TcpResult> {
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = connect({ host: address, port, timeout: PROBE_TIMEOUT_MS });
    const done = (ok: boolean, error?: string) => {
      socket.destroy();
      resolve({ address, family, ok, ms: Date.now() - start, error });
    };
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false, 'TIMEOUT'));
    socket.once('error', (error) => done(false, describeError(error)));
  });
}

export async function runProbe(target: ProbeTarget): Promise<ProbeResult> {
  const url = new URL(target.url);
  const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);

  const dnsStart = Date.now();
  let addresses: { address: string; family: number }[] = [];
  let dns: ProbeResult['dns'];
  try {
    addresses = await withTimeout(
      lookup(url.hostname, { all: true }),
      'lookup',
    );
    dns = { ok: true, ms: Date.now() - dnsStart };
  } catch (error) {
    dns = { ok: false, ms: Date.now() - dnsStart, error: describeError(error) };
  }

  const [tcp, http] = await Promise.all([
    Promise.all(addresses.map((a) => tcpConnect(a.address, a.family, port))),
    (async (): Promise<ProbeResult['http']> => {
      const start = Date.now();
      try {
        const response = await fetch(url, {
          redirect: 'manual',
          signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
        });
        await response.body?.cancel();
        return { ok: true, status: response.status, ms: Date.now() - start };
      } catch (error) {
        return {
          ok: false,
          ms: Date.now() - start,
          error: describeError(error),
        };
      }
    })(),
  ]);

  return { ...target, dns, tcp, http };
}

export function runProbes(publicOrigin?: string): Promise<ProbeResult[]> {
  return Promise.all(probeTargets(publicOrigin).map(runProbe));
}

/** Any HTTP answer (even 401 or 404) proves the path works. */
export function reachable(result: ProbeResult): boolean {
  return result.http.ok;
}
