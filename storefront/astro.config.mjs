import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

const mode = process.env.NODE_ENV === 'development' ? 'development' : 'production';
const fileEnv = loadEnv(mode, process.cwd(), '');
const siteUrl = (process.env.SITE_URL || fileEnv.SITE_URL || '').trim().replace(/\/+$/g, '');

export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  site: siteUrl || undefined,
  integrations: [sitemap({ filter: (page) => !page.includes('/catalog.json') })],
});
