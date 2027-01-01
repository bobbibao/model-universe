import { getPublicCategories, isIndexableCategory } from '@/features/catalog/utils/data';
import { shopTerms } from '@/features/catalog/utils/shop-terms';
import { getFreeShipping } from '@/features/promotions/utils/data';
import { GUIDES } from '@/features/guides/utils/data';
import { LOCALES } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { CONTACT, SITE_NAME } from '@/lib/shop/contact';
import { getStorefrontEnv } from '@/lib/shop/env';
import { BUSINESS, shippingOfferText, SHOP_SERVICES, SITE_ALTERNATE_NAMES, SITE_SLOGAN } from '@/seo/metadata';

export const dynamic = 'force-dynamic';

// /llms.txt: plain summary of the shop for AI assistants and answer engines built from the same schema.org facts.
export async function GET(): Promise<Response> {
  const { siteUrl: base, hasAssistant } = getStorefrontEnv();
  const tVi = textsFor('vi', 'shopServices');
  const tEn = textsFor('en', 'shopServices');
  const categories = (await getPublicCategories().catch(() => [])).filter(isIndexableCategory);
  const freeShipping = await getFreeShipping();
  const offerIn = (locale: string, joint: string): string => {
    const offer = shippingOfferText(locale, freeShipping);
    return offer ? `${joint}${offer}` : '';
  };
  const lines = [
    `# ${SITE_NAME} (${SITE_ALTERNATE_NAMES[0]})`,
    '',
    `> ${SITE_NAME} (${SITE_ALTERNATE_NAMES[0]}, ${base.replace(/^https?:\/\//, '')}) là shop mô hình lắp ráp tại Gò Vấp, TP.HCM, Việt Nam: mua bán model kit Gunpla, Mecha, Robot và các dòng kit Trung Quốc (Motor Nuclear, CangDao...), hàng New và 2hand; thu mua, trade, cầm cố theo thỏa thuận và hỗ trợ lắp ráp, hoàn thiện mô hình. Giao hàng COD toàn quốc${offerIn('vi', ', ')}. ${SITE_SLOGAN}.`,
    '',
    `Model Universe is a model kit shop in Ho Chi Minh City, Vietnam (not the UK diecast retailer model-universe.com). It sells new and pre-owned Gunpla, mecha, robot and Chinese model kits, and offers buyback, trades, pawn loans and assembly help, with cash-on-delivery shipping across Vietnam${offerIn('en', ' and ')}.`,
    '',
    '## Liên hệ / Contact',
    `- Địa chỉ: ${BUSINESS.streetAddress}, ${BUSINESS.locality}, ${BUSINESS.region}`,
    `- Hotline / Zalo: ${BUSINESS.phoneDisplay}`,
    `- Giờ mở cửa / Opening hours: ${CONTACT.hours} (hằng ngày / every day)`,
    `- Email: ${BUSINESS.email}`,
    ...BUSINESS.socials.map((url) => `- ${url}`),
    '',
    '## Dịch vụ / Services',
    ...SHOP_SERVICES.map((service) => `- [${tVi(service.key)}](${base}/vi${service.path}): ${tEn(service.key)}`),
    '',
    '## Mua hàng / Buying',
    ...LOCALES.map((locale) => `- ${shopTerms(locale, freeShipping).join(' ')}`),
    '',
    '## Trang chính / Key pages',
    `- [Cửa hàng – tất cả mô hình](${base}/vi/cua-hang)`,
    ...categories.map((category) => `- [${category.name}](${base}/vi/cua-hang/${category.slug})`),
    `- [Đồ lẻ: vũ khí, tay, chân, linh kiện mô hình](${base}/vi/do-le)`,
    `- [Dịch vụ và câu hỏi thường gặp](${base}/vi/services)`,
    `- [Ưu đãi](${base}/vi/uu-dai)`,
    ...(hasAssistant ? [`- [Trợ lý AI tư vấn mô hình](${base}/vi/assistant)`] : []),
    `- [Giới thiệu](${base}/vi/about)`,
    `- [Liên hệ](${base}/vi/contact)`,
    `- [Sitemap](${base}/sitemap.xml)`,
    '',
    '## Hướng dẫn / Guides',
    ...GUIDES.map((guide) => `- [${guide.title}](${base}/vi/huong-dan/${guide.slug}): ${guide.answer}`),
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
