import type { APIRoute } from 'astro';

import { instanceName, publicOrigin, runProbes } from '../../lib/netProbe';
import { isSiteIndexable } from '../../lib/siteEnv';

export const prerender = false;

/** JSON form of `/diag`: the same live connectivity probes. */
export const GET: APIRoute = async ({ request, url }) => {
  // Unauthenticated and reveals egress details; never expose it in production.
  if (isSiteIndexable()) {
    return new Response('Not found', { status: 404 });
  }

  const results = await runProbes(publicOrigin(request, url));
  return new Response(
    JSON.stringify(
      { node: process.version, instance: instanceName(), results },
      null,
      2,
    ),
    {
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-store',
      },
    },
  );
};
