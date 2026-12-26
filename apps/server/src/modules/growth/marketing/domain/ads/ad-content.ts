import type { AdPlatformName } from '../shared/capability.js';

export type AdObjective = 'traffic' | 'conversions';

/** The texts of an ad; each platform uses its own. */
export interface IAdTexts {
  /** Meta. */
  readonly headline: string | null;
  readonly primaryText: string | null;
  /** Google Search. */
  readonly headlines: readonly string[];
  readonly descriptions: readonly string[];
  readonly keywords: readonly string[];
  /** TikTok. */
  readonly adText: string | null;
}

/** How long the texts may be; the limits of the platforms. */
export const TEXT_LIMITS = {
  headline: 40,
  primaryText: 2_000,
  adText: 100,
  headlines: { items: 15, length: 30 },
  descriptions: { items: 4, length: 90 },
  keywords: { items: 50, length: 80 },
} as const;

const HAS_ITS_TEXTS: Readonly<Record<AdPlatformName, (texts: IAdTexts, hasMedia: boolean) => boolean>> = {
  meta: ({ headline, primaryText }, hasMedia) => Boolean(headline && primaryText) && hasMedia,
  google: ({ headlines, descriptions, keywords }) =>
    headlines.length >= 3 && descriptions.length >= 2 && keywords.length > 0,
  tiktok: ({ adText }, hasMedia) => Boolean(adText) && hasMedia,
};
const NEEDS: Readonly<Record<AdPlatformName, string>> = {
  meta: 'A Meta ad needs a headline, a text and a picture.',
  google: 'A Google Search ad needs 3 to 15 headlines, 2 to 4 descriptions and keywords.',
  tiktok: 'A TikTok ad needs a text and a video.',
};

/** What an ad on this platform still lacks; `null` when it can be created. */
export const missingContent = (platform: AdPlatformName, texts: IAdTexts, hasMedia: boolean): string | null =>
  HAS_ITS_TEXTS[platform](texts, hasMedia) ? null : NEEDS[platform];
