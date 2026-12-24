import type { Request } from 'express';
import { expect, it } from 'vitest';
import { readAttribution } from '#modules/sales/checkout/presentation/attribution.cookie.js';

const read = (content: unknown) => {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  return readAttribution({ headers: { cookie: `attribution=${encodeURIComponent(text)}` } } as Request);
};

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
  expect(readAttribution({ headers: {} } as Request)).toBeNull();
});
