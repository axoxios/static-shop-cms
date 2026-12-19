import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.astro/**',
      '**/.wrangler/**',
      '**/vendor/**',
      '**/package-lock.json',
      '**/.restore-drill/**',
      'docs/superpowers/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    // Classic browser script consumed via Alpine's x-data="adminApp()" in index.html;
    // ESLint cannot see that reference, so the unused-vars rule would be a false positive.
    files: ['worker/public/admin/app.js'],
    rules: { '@typescript-eslint/no-unused-vars': 'off' },
  },
];
