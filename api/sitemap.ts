import type { VercelRequest, VercelResponse } from '@vercel/node';

const SITEMAP_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  '  <url>',
  '    <loc>https://glamourgalleria.top/</loc>',
  '    <lastmod>2026-11-30</lastmod>',
  '    <changefreq>daily</changefreq>',
  '    <priority>1.0</priority>',
  '  </url>',
  '</urlset>',
  '',
].join('\n');

export default function handler(req: VercelRequest, res: VercelResponse): void {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('Method Not Allowed');
    return;
  }
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }
  res.status(200).send(SITEMAP_XML);
}
