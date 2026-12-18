/**
 * Static shop branding configuration (see DECISIONS.md N1).
 * No `settings` table in D1 and no branding screen in Admin.
 * To update shop name, SEO description, logo, favicon, or default OG image,
 * edit this file / files in `public/` and redeploy Cloudflare Pages.
 */
export const siteConfig = {
  name: 'Cửa Hàng Sản Phẩm',
  description: 'Giới thiệu các sản phẩm chất lượng, giá tốt, cập nhật thường xuyên.',
  logo: '/favicon.svg',
  favicon: '/favicon.svg',
  defaultOgImage: '/placeholder-product.svg',
  locale: 'vi_VN',
} as const;
