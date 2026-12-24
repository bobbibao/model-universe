import { isLocale, type Locale } from '@/i18n/config';

/** What people type to find each page; not shown, so not a text to translate. */
const SEARCH_KEYWORDS = {
  about: {
    vi: [
      'vũ trụ mô hình',
      'model universe là gì',
      'giới thiệu model universe',
      'shop mô hình uy tín',
      'shop mô hình gò vấp',
    ],
  },
  contact: {
    vi: [
      'liên hệ model universe',
      'địa chỉ shop mô hình',
      'shop mô hình gò vấp',
      'shop gundam tphcm',
      'shop mô hình lê đức thọ',
    ],
  },
  store: {
    vi: [
      'mô hình lắp ráp',
      'cửa hàng mô hình',
      'shop gundam',
      'gunpla 2hand',
      'mô hình mecha',
      'mô hình robot',
      'mô hình lắp ráp trung quốc',
      'motor nuclear',
      'cangdao',
    ],
  },
  home: {
    vi: [
      'model universe',
      'vũ trụ mô hình',
      'mô hình lắp ráp',
      'shop mô hình gò vấp',
      'mô hình mecha',
      'mô hình lắp ráp trung quốc',
      'gundam 2hand',
      'thu mua mô hình',
      'cầm mô hình',
    ],
    en: [
      'model universe',
      'model kits vietnam',
      'gunpla vietnam',
      'mecha model kits',
      'chinese model kits',
      'pre-owned gunpla',
    ],
  },
  loyalty: {
    vi: ['hội viên mô hình', 'tích điểm mô hình', 'ưu đãi gunpla', 'collector club'],
  },
  services: {
    vi: [
      'dịch vụ mô hình',
      'thu mua mô hình',
      'trade mô hình',
      'cầm mô hình',
      'lắp ráp mô hình thuê',
      'giữ hàng mô hình',
    ],
  },
  partner: {
    vi: ['ký gửi mô hình', 'hợp tác bán mô hình', 'đối tác mô hình'],
  },
  pawn: {
    vi: ['cầm mô hình', 'cầm đồ mô hình', 'cầm gundam', 'cầm cố mô hình', 'cầm figure', 'cầm mô hình gò vấp'],
  },
  sell: {
    vi: [
      'thu mua mô hình',
      'thu mua gundam',
      'thu mua gunpla cũ',
      'thu mua mô hình cũ',
      'thu mua mô hình lắp ráp',
      'thanh lý mô hình',
      'thu mua motor nuclear',
    ],
  },
  trade: {
    vi: [
      'trade mô hình',
      'trao đổi mô hình',
      'đổi gundam',
      'thu cũ đổi mới mô hình',
      'trade gunpla',
      'đổi mô hình cũ lấy mới',
    ],
  },
  deals: {
    vi: ['ưu đãi mô hình', 'voucher mô hình', 'sale gundam', 'flash sale mô hình', 'mô hình giá rẻ'],
  },
} as const satisfies Record<string, Partial<Record<Locale, readonly string[]>>>;

export const searchKeywords = (locale: string, page: keyof typeof SEARCH_KEYWORDS): readonly string[] | undefined => {
  const byLanguage: Partial<Record<Locale, readonly string[]>> = SEARCH_KEYWORDS[page];
  return isLocale(locale) ? byLanguage[locale] : undefined;
};
