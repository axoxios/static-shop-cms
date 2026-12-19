import type { APIRoute } from 'astro';
import { getSiteUrl } from '../lib/env';
import { buildRobotsTxt } from '../lib/robots';

export const GET: APIRoute = () => {
  return new Response(buildRobotsTxt(getSiteUrl()), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
