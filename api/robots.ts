import type { VercelRequest, VercelResponse } from '@vercel/node';

const ROBOTS_TXT = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /admin',
  'Disallow: /*mode=admin*',
  '',
  'Sitemap: https://glamourgalleria.top/sitemap.xml',
  '',
].join('\n');

export default function handler(req: VercelRequest, res: VercelResponse): void {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Method Not Allowed');
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }
  res.status(200).send(ROBOTS_TXT);
}
