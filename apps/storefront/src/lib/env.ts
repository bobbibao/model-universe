import { z } from 'zod';

const DEFAULT_SITE_URL = 'http://localhost:6050';
/** The api process of `apps/server` on a developer's machine. */
const DEFAULT_API_URL = 'http://localhost:3000';

const envSchema = z.object({
  SHOP_PUBLIC_URL: z.string().trim().optional(),
  SHOP_API_URL: z.string().trim().optional(),
  SHOP_HAS_ASSISTANT: z.stringbool().default(false),
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().trim().optional(),
  NEXT_PUBLIC_BING_SITE_VERIFICATION: z.string().trim().optional(),
});

export interface IStorefrontEnv {
  readonly siteUrl: string;
  /** Where this process reaches the API; visitors reach it at `/api` of the site. */
  readonly apiUrl: string;
  /** Whether the Agent Server answers customers; without it no page leads to the assistant. */
  readonly hasAssistant: boolean;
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
    SHOP_API_URL: source.SHOP_API_URL,
    SHOP_HAS_ASSISTANT: source.SHOP_HAS_ASSISTANT,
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
    siteUrl: normalizeUrl(parsed.SHOP_PUBLIC_URL, DEFAULT_SITE_URL),
    apiUrl: normalizeUrl(parsed.SHOP_API_URL, DEFAULT_API_URL),
    hasAssistant: parsed.SHOP_HAS_ASSISTANT,
    googleSiteVerification: googleVerification,
    bingSiteVerification: bingVerification,
  };
};

/** Public origin for canonical URLs, Open Graph, robots.txt and sitemap.xml (no trailing slash). */
export const getSiteUrl = (source: NodeJS.ProcessEnv = process.env): string => getStorefrontEnv(source).siteUrl;
