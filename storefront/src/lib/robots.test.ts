import { describe, expect, it } from 'vitest';
import { buildRobotsTxt } from './robots';

describe('buildRobotsTxt', () => {
  it('points at the sitemap index, tolerating a trailing slash', () => {
    const txt = buildRobotsTxt('https://shop.example.test/');
    expect(txt.split('\n')[0]).toBe('User-agent: *');
    expect(txt).toContain('Sitemap: https://shop.example.test/sitemap-index.xml');
    expect(txt).toContain('Allow: /');
    expect(txt).toContain('\n\nSitemap:');
    expect(txt.endsWith('\n')).toBe(true);
  });

  it('fails closed when SITE_URL is empty', () => {
    expect(() => buildRobotsTxt('')).toThrow('[robots.txt] Missing required SITE_URL environment variable.');
  });

  it('fails closed when SITE_URL is only whitespace', () => {
    expect(() => buildRobotsTxt('   ')).toThrow('[robots.txt] Missing required SITE_URL environment variable.');
  });
});
