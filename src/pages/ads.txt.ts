import type { APIRoute } from 'astro';
import { SITE } from '../config';

export const GET: APIRoute = () => {
  const rawId = SITE.adsensePublisherId.trim();
  const pubId = rawId.replace(/^ca-/, '');

  const body = pubId
    ? `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`
    : '# Google AdSense Publisher ID is not configured yet in src/config.ts.\n';

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  });
};
