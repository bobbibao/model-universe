'use client';

import Script from 'next/script';
import { useEffect, useRef } from 'react';
import { usePathname } from '@/i18n/navigation';
import { useConsent } from '../utils/consent';
import { type ITagIds, tagsOf } from '../utils/tags';
import { setGoogleAdsTarget, trackPage } from '../utils/tracking';

/** Loads the tags that measure ads, and only for who agreed to them. */
export const MarketingTags = ({ ids }: { readonly ids: ITagIds }) => {
  const isAllowed = useConsent()?.marketing === true;
  const pathname = usePathname();
  const counted = useRef(pathname);
  const { googleTagId, googleAdsConversionLabel } = ids;

  useEffect(() => {
    setGoogleAdsTarget(
      googleTagId === undefined || googleAdsConversionLabel === undefined
        ? undefined
        : `${googleTagId}/${googleAdsConversionLabel}`,
    );
  }, [googleTagId, googleAdsConversionLabel]);

  useEffect(() => {
    // The start code counts the page it is loaded on.
    if (counted.current === pathname) return;
    counted.current = pathname;
    trackPage(pathname);
  }, [pathname]);

  if (!isAllowed) return null;
  return tagsOf(ids).map(({ key, source, code }) => (
    <span key={key} hidden>
      {source === undefined ? null : <Script id={`tag-${key}-source`} src={source} />}
      <Script id={`tag-${key}`}>{code}</Script>
    </span>
  ));
};
