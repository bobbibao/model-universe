import { SHOP_CONTACT } from '@mu/domain';
import { SHOP_TIME_ZONE } from '@mu/ui';

const { name, localPhone, opensAt, closesAt, ...contact } = SHOP_CONTACT;

export const SITE_NAME = name;

export const CONTACT = {
  ...contact,
  tel: `tel:${contact.phone}`,
  zalo: `https://zalo.me/${localPhone}`,
  messenger: 'https://m.me/modeluniverse.vn',
  tiktokHandle: '@model.universe.c',
  mapsUrl: 'https://maps.google.com/?q=730/126+Le+Duc+Tho+An+Hoi+Dong+Go+Vap+Ho+Chi+Minh',
} as const;

export const messengerWithText = (text: string): string => `${CONTACT.messenger}?text=${encodeURIComponent(text)}`;

/** Whether the showroom is open at `now`, by the clock in Vietnam. */
export const isShopOpen = (now: Date = new Date()): boolean => {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: SHOP_TIME_ZONE }).format(now),
  );
  return hour >= opensAt && hour < closesAt;
};
