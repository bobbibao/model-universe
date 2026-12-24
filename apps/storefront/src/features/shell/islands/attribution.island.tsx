'use client';

import { useEffect } from 'react';
import { usePathname } from '@/i18n/navigation';

/** The server reads this cookie when an order is placed. */
const COOKIE_NAME = 'attribution';
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const CLICK_ID_TYPES = ['fbclid', 'gclid', 'ttclid'] as const;
const MAX_TAG = 100;
const MAX_CLICK_ID = 255;
const MAX_PATH = 200;

/** What the address says about the campaign that brought somebody; `null` when they came by themselves. */
const attributionOf = ({ search, pathname }: Pick<Location, 'search' | 'pathname'>) => {
  const params = new URLSearchParams(search);
  const read = (name: string, maxLength = MAX_TAG): string | null => {
    const value = params.get(name)?.trim().slice(0, maxLength) ?? '';
    return value === '' ? null : value;
  };
  const clickIdType = CLICK_ID_TYPES.find((type) => read(type) !== null) ?? null;
  const tags = {
    utmSource: read('utm_source'),
    utmMedium: read('utm_medium'),
    utmCampaign: read('utm_campaign'),
    utmContent: read('utm_content'),
    utmTerm: read('utm_term'),
    clickId: clickIdType && read(clickIdType, MAX_CLICK_ID),
  };
  if (Object.values(tags).every((value) => value === null)) return null;
  return { ...tags, clickIdType, landingPath: pathname.slice(0, MAX_PATH) };
};

/** Remembers the last campaign that brought this visitor for 30 days; who comes back by themselves keeps it. */
export const AttributionIsland = () => {
  const pathname = usePathname();

  useEffect(() => {
    const attribution = attributionOf(location);
    if (!attribution) return;
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    const value = encodeURIComponent(JSON.stringify(attribution));
    document.cookie = `${COOKIE_NAME}=${value}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  }, [pathname]);

  return null;
};
