import type { AdPlatformName } from '../shared/capability.js';

const AD_SOURCES: Readonly<Record<AdPlatformName, string>> = { meta: 'facebook', google: 'google', tiktok: 'tiktok' };

const track = (shopUrl: string, path: string, tags: Readonly<Record<string, string>>): string => {
  const link = new URL(path, `${shopUrl}/`);
  for (const [name, value] of Object.entries(tags)) link.searchParams.set(name, value);
  return link.href;
};

export const postLink = (shopUrl: string, path: string, campaign: string): string =>
  track(shopUrl, path, { utm_source: 'facebook', utm_medium: 'social', utm_campaign: campaign });

export const adLink = (
  shopUrl: string,
  {
    platform,
    path,
    campaign,
    ref,
  }: Readonly<Record<'path' | 'campaign' | 'ref', string>> & { platform: AdPlatformName },
): string =>
  track(shopUrl, path, {
    utm_source: AD_SOURCES[platform],
    utm_medium: 'cpc',
    utm_campaign: campaign,
    utm_content: ref,
  });

/** Platforms fetch pictures themselves, so an upload of the shop needs its full address. */
export const publicAddress = (shopUrl: string, url: string): string =>
  /^https?:\/\//i.test(url) ? url : `${shopUrl}/${url.replace(/^\/+/, '')}`;
