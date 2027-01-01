import { z } from 'zod';
import type { IAdCreative } from '../../../domain/ads/ad.entity.js';

const text = z.string().nullable().catch(null);
const texts = z.array(z.string()).catch([]);

/** The texts of an ad as the first shop stores them; it leaves out what is empty. */
const storedCreativeSchema = z
  .object({
    headline: text,
    primary_text: text,
    headlines: texts,
    descriptions: texts,
    keywords: texts,
    ad_text: text,
    image_url: text,
    video_url: text,
  })
  .transform((stored): IAdCreative => ({
    headline: stored.headline,
    primaryText: stored.primary_text,
    headlines: stored.headlines,
    descriptions: stored.descriptions,
    keywords: stored.keywords,
    adText: stored.ad_text,
    mediaUrl: stored.video_url ?? stored.image_url,
  }));

export const readCreative = (stored: unknown): IAdCreative => storedCreativeSchema.parse(stored);

export const writeCreative = (creative: IAdCreative, isVideo: boolean): object => ({
  headline: creative.headline,
  primary_text: creative.primaryText,
  headlines: creative.headlines,
  descriptions: creative.descriptions,
  keywords: creative.keywords,
  ad_text: creative.adText,
  [isVideo ? 'video_url' : 'image_url']: creative.mediaUrl,
});
