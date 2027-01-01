import { parseCookie } from 'cookie';
import type { Request } from 'express';
import { z } from 'zod';
import type { INewOrder } from '../../orders/index.js';

const ATTRIBUTION = 'attribution';
const CONSENT = 'consent';
const CLICK_ID_TYPES = ['fbclid', 'gclid', 'ttclid'] as const;

/** Whatever the browser sends that is not usable counts as missing. */
const text = (maxLength: number) =>
  z
    .string()
    .transform((value) => value.trim().slice(0, maxLength))
    .refine((value) => value !== '')
    .nullable()
    .catch(null);

const attributionSchema = z
  .object({
    utmSource: text(100),
    utmMedium: text(100),
    utmCampaign: text(100),
    utmContent: text(100),
    utmTerm: text(100),
    clickId: text(255),
    clickIdType: z.enum(CLICK_ID_TYPES).nullable().catch(null),
    landingPath: text(200).transform((path) => (path && /^\/(?!\/)/.test(path) ? path : null)),
  })
  .transform((value) => (value.clickId && value.clickIdType ? value : { ...value, clickId: null, clickIdType: null }));

/** What the banner saves once the visitor chose. */
const consentSchema = z.object({ v: z.literal(1), marketing: z.boolean() });

/** `undefined` for a missing cookie and for one that is no JSON. */
const readJson = (cookies: ReturnType<typeof parseCookie>, name: string): unknown => {
  try {
    return JSON.parse(cookies[name] ?? '') as unknown;
  } catch {
    return undefined;
  }
};

/**
 * What the storefront keeps in cookies: the last campaign that brought this visitor, `null` for a direct visit, and
 * whether they agreed to marketing.
 */
export const readVisit = (request: Request): Pick<INewOrder, 'attribution' | 'hasMarketingConsent'> => {
  const cookies = parseCookie(request.headers.cookie ?? '');
  const { data } = attributionSchema.safeParse(readJson(cookies, ATTRIBUTION));
  return {
    attribution: data && (data.utmSource ?? data.utmCampaign ?? data.clickId) ? data : null,
    hasMarketingConsent: consentSchema.safeParse(readJson(cookies, CONSENT)).data?.marketing ?? false,
  };
};
