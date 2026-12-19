export function buildRobotsTxt(siteUrl: string): string {
  const base = siteUrl.trim().replace(/\/+$/g, '');
  if (!base) {
    throw new Error('[robots.txt] Missing required SITE_URL environment variable.');
  }
  return ['User-agent: *', 'Allow: /', '', `Sitemap: ${base}/sitemap-index.xml`, ''].join('\n');
}
