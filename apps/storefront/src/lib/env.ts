import { z } from 'zod';

const DEFAULT_SITE_URL = 'http://localhost:6050';

const envSchema = z.object({
  SHOP_PUBLIC_URL: z.string().trim().optional(),
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().trim().optional(),
  NEXT_PUBLIC_BING_SITE_VERIFICATION: z.string().trim().optional(),
});

export interface IStorefrontEnv {
  readonly siteUrl: string;
  readonly googleSiteVerification: string | undefined;
  readonly bingSiteVerification: string | undefined;
}

const normalizeUrl = (raw: string | undefined): string => {
  const candidate = raw && raw.length > 0 ? raw : DEFAULT_SITE_URL;
  return candidate.replace(/\/+$/, '');
};

export const getStorefrontEnv = (source: NodeJS.ProcessEnv = process.env): IStorefrontEnv => {
  const parsed = envSchema.parse({
    SHOP_PUBLIC_URL: source.SHOP_PUBLIC_URL,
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

  return {
    siteUrl: normalizeUrl(parsed.SHOP_PUBLIC_URL),
    googleSiteVerification: googleVerification,
    bingSiteVerification: bingVerification,
  };
};

/** Public origin for canonical URLs, Open Graph, robots.txt and sitemap.xml (no trailing slash). */
export const getSiteUrl = (source: NodeJS.ProcessEnv = process.env): string => getStorefrontEnv(source).siteUrl;
