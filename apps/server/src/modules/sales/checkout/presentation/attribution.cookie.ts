import { parseCookie } from 'cookie';
import type { Request } from 'express';
import { z } from 'zod';
import type { INewOrder } from '../../orders/index.js';

const COOKIE_NAME = 'attribution';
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

/** The last campaign that brought this visitor, which the storefront keeps in a cookie; `null` for a direct visit. */
export const readAttribution = (request: Request): INewOrder['attribution'] => {
  const cookie = parseCookie(request.headers.cookie ?? '')[COOKIE_NAME];
  if (!cookie) return null;
  let content: unknown;
  try {
    content = JSON.parse(cookie);
  } catch {
    return null;
  }
  const { data } = attributionSchema.safeParse(content);
  return data && (data.utmSource ?? data.utmCampaign ?? data.clickId) ? data : null;
};
