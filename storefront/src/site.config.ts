export interface LivingSpaceConfig {
  id: string;
  title: string;
  subtitle: string;
  categorySlugs: string[];
  image?: string;
}

export interface ServiceCommitment {
  title: string;
  description: string;
}

export interface SiteConfig {
  name: string;
  tagline: string;
  description: string;
  logo: string;
  favicon: string;
  defaultOgImage: string;
  locale: string;
  announcement: string;
  contact: {
    hotlineDisplay: string;
    hotlineTel: string;
    zaloUrl: string;
    address: string;
    hours: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    image: string;
    imageAlt: string;
  };
  livingSpaces: LivingSpaceConfig[];
  brandStory: { title: string; body: string };
  commitments: ServiceCommitment[];
}

/**
 * Cấu hình thương hiệu tĩnh (DECISIONS.md N1).
 * Mục để trống sẽ được ẩn, không có nội dung dự phòng.
 */
export const siteConfig: SiteConfig = {
  name: 'Xưởng Gỗ Sơn Hải',
  tagline: '', // để trống, ẩn. Chủ shop cung cấp (Q1)
  description: 'Xưởng Gỗ Sơn Hải', // meta description tạm bằng tên shop, chờ Q1 để thay bằng mô tả thật
  logo: '/favicon.svg',
  favicon: '/favicon.svg',
  defaultOgImage: '/og-share.jpg', // bản 1200x630 JPEG cắt từ ảnh hero đã được duyệt (Q2), dùng làm og:image mặc định khi chia sẻ (xem 5.4). Ảnh hero gốc: hero-living-room.png
  locale: 'vi_VN',
  announcement: '', // để trống thì ẩn Announcement Bar
  contact: {
    hotlineDisplay: '0386 407 120',
    hotlineTel: '+84386407120',
    zaloUrl: 'https://zalo.me/0386407120',
    address: '', // để trống thì ẩn dòng địa chỉ ở footer
    hours: '', // để trống thì ẩn giờ mở cửa ở footer
  },
  hero: {
    eyebrow: '', // để trống thì ẩn eyebrow. Chủ shop cung cấp (Q1)
    title: '', // để trống và image rỗng thì không render hero. H1 trang chủ là siteConfig.name (#56). Chủ shop cung cấp (Q1)
    subtitle: '', // để trống thì ẩn
    ctaLabel: '', // để trống thì ẩn nút CTA của hero
    image: '/hero-living-room.png', // Q2 đã được chủ sản phẩm duyệt. Bản gốc: docs/assets-src/hero-living-room.png
    imageAlt: 'Phòng khách với sofa nhung, lò sưởi đá cẩm thạch và cửa sổ khung gỗ',
  },
  livingSpaces: [], // rỗng thì ẩn section và link nav #khong-gian (P0, xem 5.3)
  brandStory: {
    title: 'Triết lý thiết kế',
    body: '', // để trống thì ẩn section
  },
  commitments: [], // mảng rỗng thì ẩn section
};
