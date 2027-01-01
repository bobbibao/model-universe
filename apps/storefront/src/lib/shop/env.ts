import { z } from 'zod';
import type { ITagIds } from '@/features/consent/utils/tags';

const DEFAULT_SITE_URL = 'http://localhost:6050';
/** The api process of `apps/server` on a developer's machine. */
const DEFAULT_API_URL = 'http://localhost:3000';

/** Written into a script of the page, so anything that is no id counts as none. */
const tagId = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{4,40}$/)
  .optional()
  .catch(undefined);

const envSchema = z.object({
  SHOP_PUBLIC_URL: z.string().trim().optional(),
  ADMIN_PUBLIC_URL: z.string().trim().optional(),
  SHOP_API_URL: z.string().trim().optional(),
  MEDIA_PUBLIC_URL: z.string().trim().optional(),
  SHOP_HAS_ASSISTANT: z.stringbool().default(false),
  META_PIXEL_ID: tagId,
  TIKTOK_PIXEL_ID: tagId,
  GOOGLE_TAG_ID: tagId,
  GOOGLE_ADS_CONVERSION_LABEL: tagId,
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().trim().optional(),
  NEXT_PUBLIC_BING_SITE_VERIFICATION: z.string().trim().optional(),
});

export interface IStorefrontEnv {
  readonly siteUrl: string;
  /** The admin site: at a host of its own, or at `/admin` of this one. */
  readonly adminUrl: string;
  /** Where this process reaches the API; visitors reach it at `/api` of the site. */
  readonly apiUrl: string;
  /** Where the pictures that staff uploaded are; without it no page chooses among them. */
  readonly mediaUrl: string | undefined;
  /** Whether the Agent Server answers customers; without it no page leads to the assistant. */
  readonly hasAssistant: boolean;
  /** The accounts that measure ads. */
  readonly tagIds: ITagIds;
  readonly googleSiteVerification: string | undefined;
  readonly bingSiteVerification: string | undefined;
}

const normalizeUrl = (raw: string | undefined, fallback: string): string => {
  const candidate = raw && raw.length > 0 ? raw : fallback;
  return candidate.replace(/\/+$/, '');
};

export const getStorefrontEnv = (source: NodeJS.ProcessEnv = process.env): IStorefrontEnv => {
  const parsed = envSchema.parse({
    SHOP_PUBLIC_URL: source.SHOP_PUBLIC_URL,
    ADMIN_PUBLIC_URL: source.ADMIN_PUBLIC_URL,
    SHOP_API_URL: source.SHOP_API_URL,
    MEDIA_PUBLIC_URL: source.MEDIA_PUBLIC_URL,
    SHOP_HAS_ASSISTANT: source.SHOP_HAS_ASSISTANT,
    META_PIXEL_ID: source.META_PIXEL_ID,
    TIKTOK_PIXEL_ID: source.TIKTOK_PIXEL_ID,
    GOOGLE_TAG_ID: source.GOOGLE_TAG_ID,
    GOOGLE_ADS_CONVERSION_LABEL: source.GOOGLE_ADS_CONVERSION_LABEL,
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: source.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    NEXT_PUBLIC_BING_SITE_VERIFICATION: source.NEXT_PUBLIC_BING_SITE_VERIFICATION,
  });

  const googleVerification =
    parsed.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION && parsed.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION.length > 0
      ? parsed.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
      : undefined;
  const bingVerification =
    parsed.NEXT_PUBLIC_BING_SITE_VERIFICATION && parsed.NEXT_PUBLIC_BING_SITE_VERIFICATION.length > 0
      ? parsed.NEXT_PUBLIC_BING_SITE_VERIFICATION
      : undefined;

  const siteUrl = normalizeUrl(parsed.SHOP_PUBLIC_URL, DEFAULT_SITE_URL);
  return {
    siteUrl,
    adminUrl: `${normalizeUrl(parsed.ADMIN_PUBLIC_URL, siteUrl)}/admin/`,
    apiUrl: normalizeUrl(parsed.SHOP_API_URL, DEFAULT_API_URL),
    mediaUrl: parsed.MEDIA_PUBLIC_URL ? normalizeUrl(parsed.MEDIA_PUBLIC_URL, '') : undefined,
    hasAssistant: parsed.SHOP_HAS_ASSISTANT,
    tagIds: {
      metaPixelId: parsed.META_PIXEL_ID,
      tiktokPixelId: parsed.TIKTOK_PIXEL_ID,
      googleTagId: parsed.GOOGLE_TAG_ID,
      googleAdsConversionLabel: parsed.GOOGLE_ADS_CONVERSION_LABEL,
    },
    googleSiteVerification: googleVerification,
    bingSiteVerification: bingVerification,
  };
};

/** Public origin for canonical URLs, Open Graph, robots.txt and sitemap.xml (no trailing slash). */
export const getSiteUrl = (source: NodeJS.ProcessEnv = process.env): string => getStorefrontEnv(source).siteUrl;
