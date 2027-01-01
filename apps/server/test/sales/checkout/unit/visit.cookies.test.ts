import type { Request } from 'express';
import { expect, it } from 'vitest';
import { readVisit } from '#modules/sales/checkout/presentation/visit.cookies.js';

const visitOf = (name: string, content: unknown) => {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return readVisit({ headers: { cookie: `${name}=${encodeURIComponent(text)}` } } as Request);
};
const read = (content: unknown) => visitOf('attribution', content).attribution;

it('keeps the campaign and drops what is not usable', () => {
  const campaign = {
    utmSource: ' facebook ',
    utmMedium: 7,
    clickId: 'abc',
    clickIdType: 'other',
    landingPath: '//evil',
  };
  expect(read(campaign)).toEqual({
    utmSource: 'facebook',
    utmMedium: null,
    utmCampaign: null,
    utmContent: null,
    utmTerm: null,
    clickId: null,
    clickIdType: null,
    landingPath: null,
  });
});

it.each([['no JSON'], ['null'], ['[]'], [{ landingPath: '/vi' }]])('is nothing for %j', (content) => {
  expect(read(content)).toBeNull();
});

it('is nothing without a cookie', () => {
  expect(readVisit({ headers: {} } as Request)).toEqual({ attribution: null, hasMarketingConsent: false });
});

it.each([
  [{ v: 1, analytics: true, marketing: true }, true],
  [{ v: 1, analytics: true, marketing: false }, false],
  [{ v: 2, marketing: true }, false],
  [{ v: 1, marketing: 'true' }, false],
  ['no JSON', false],
])('takes %j as consent to marketing: %s', (content, hasConsent) => {
  expect(visitOf('consent', content).hasMarketingConsent).toBe(hasConsent);
});
