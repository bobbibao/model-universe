import { SHOP_TIME_ZONE } from '@mu/ui';

// One source of shop contact channels shared by the footer, contact page, llms.txt and schema.org HobbyShop data.
const PHONE_DIGITS = '0373725104';

export const CONTACT = {
  phone: '+84373725104',
  phoneDisplay: '0373 725 104',
  tel: `tel:+84${PHONE_DIGITS.slice(1)}`,
  zalo: `https://zalo.me/${PHONE_DIGITS}`,
  facebook: 'https://www.facebook.com/modeluniverse.vn',
  messenger: 'https://m.me/modeluniverse.vn',
  tiktok: 'https://www.tiktok.com/@model.universe.c',
  tiktokHandle: '@model.universe.c',
  email: 'contact@modeluniverse.vn',
  supportEmail: 'support@modeluniverse.vn',
  streetAddress: '730/126 Lê Đức Thọ',
  locality: 'An Hội Đông, Gò Vấp',
  region: 'Thành phố Hồ Chí Minh',
  addressLine: '730/126 Lê Đức Thọ, An Hội Đông (Gò Vấp), TP. Hồ Chí Minh',
  addressLineEn: '730/126 Lê Đức Thọ, An Hội Đông (Gò Vấp), Ho Chi Minh City',
  mapsUrl: 'https://maps.google.com/?q=730/126+Le+Duc+Tho+An+Hoi+Dong+Go+Vap+Ho+Chi+Minh',
  hours: '08:00 – 22:00',
} as const;

const OPEN_FROM_HOUR = 8;
const OPEN_UNTIL_HOUR = 22;

export const messengerWithText = (text: string): string => `${CONTACT.messenger}?text=${encodeURIComponent(text)}`;

export const addressLine = (locale: string): string => (locale === 'en' ? CONTACT.addressLineEn : CONTACT.addressLine);

/** Whether the showroom is open at `now` in the shop's time zone (`Asia/Ho_Chi_Minh`), 08:00–22:00 every day. */
export const isShopOpen = (now: Date = new Date()): boolean => {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: SHOP_TIME_ZONE }).format(now),
  );
  return hour >= OPEN_FROM_HOUR && hour < OPEN_UNTIL_HOUR;
};
