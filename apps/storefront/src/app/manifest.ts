import type { MetadataRoute } from 'next';
import { BRAND_ICONS } from '@/seo/metadata';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Model Universe – Vũ Trụ Mô Hình',
    short_name: 'Model Universe',
    description:
      'Mua bán mô hình lắp ráp Gunpla, Mecha, Robot, kit Trung Quốc New & 2hand. Thu mua, trade, cầm cố, hỗ trợ lắp ráp. Gò Vấp, TP.HCM, giao toàn quốc.',
    start_url: '/vi',
    display: 'standalone',
    background_color: '#102a43',
    theme_color: '#102a43',
    lang: 'vi',
    icons: [
      {
        src: BRAND_ICONS.icon192,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: BRAND_ICONS.icon512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: BRAND_ICONS.maskable512,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
