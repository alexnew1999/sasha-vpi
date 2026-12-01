import type { IncomingMessage } from 'http';
import serverless from 'serverless-http';
import { app } from '../../server/index';

type NetlifyEvent = {
  path?: string;
  rawUrl?: string;
  rawQuery?: string;
};

/** Browser path Express is registered under, e.g. /api/players/public. */
function apiUrl(event: NetlifyEvent, fallback: string): string {
  if (event.rawUrl) {
    try {
      const url = new URL(event.rawUrl);
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return url.pathname + url.search;
    } catch { /* rewritten URL — fall through */ }
  }

  const [pathOnly, search = ''] = fallback.split('?');
  const query = search ? `?${search}` : event.rawQuery ? `?${event.rawQuery}` : '';
  const marker = '/.netlify/functions/api';
  let path = pathOnly || '/';
  if (path.startsWith(marker)) path = path.slice(marker.length) || '/';
  if (!path.startsWith('/')) path = `/${path}`;
  if (path !== '/api' && !path.startsWith('/api/')) path = path === '/' ? '/api' : `/api${path}`;
  return path + query;
}

export const handler = serverless(app, {
  request(req: IncomingMessage, event: NetlifyEvent) {
    req.url = apiUrl(event, req.url || event.path || '/');
  },
});
