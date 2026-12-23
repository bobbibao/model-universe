import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { IListingPhoto } from '#modules/partners/marketplace/domain/listing-photo.js';
import { pictureExtension } from '#modules/partners/marketplace/domain/listing-photo.js';
import {
  assertShowsUnit,
  type IListingContent,
  Listing,
  type ListingStatus,
} from '#modules/partners/marketplace/domain/listing.entity.js';
import { assertMayOffer, assertStillWithinLimits } from '#modules/partners/marketplace/domain/seller-limits.policy.js';
import { listingSlug } from '#modules/partners/marketplace/infrastructure/persistence/listing-slug.js';
// The live shop keeps its own copy of this rule until cutover: a change on one side only fails here.
import { slugify } from '../../../../../web-ecommerce/src/shared/slug.js';

const content: IListingContent = {
  name: 'RG',
  brandName: 'Mẫu',
  modelCode: 'RG-1',
  scale: null,
  description: 'Mô tả',
  descriptionEn: null,
  descriptionVi: null,
  condition: 'new',
  assemblyState: 'unassembled',
  boxCondition: 'Tốt',
  includedAccessories: [],
  defects: [],
  priceVnd: 100_000,
  stock: 2,
  dispatchDays: 1,
  categoryId: 1,
  weight: null,
  dimensions: null,
};
const photo = (sha256: string): IListingPhoto => ({
  id: 1,
  ownerUserId: 1,
  url: `/uploads/products/${sha256}.png`,
  sha256,
  originalName: 'anh.png',
  publicationConsentAt: new Date(0),
});
const request = { partnerId: 5, requestKey: 'key-1', content, photoIds: [1] };
const draft = () => Listing.draft(1, request, photo('a'));
const inStatus = (status: ListingStatus) => Listing.restore({ ...draft().props, status });

describe('a listing', () => {
  it('starts as a draft with a stock number that depends on the seller and the key only', () => {
    expect(draft().props).toMatchObject({ status: 'draft', version: 1, imageUrl: '/uploads/products/a.png' });
    expect(draft().props.sku).toMatch(/^MU-P5-[0-9A-F]{16}$/);
    expect(Listing.draft(2, { ...request, content: { ...content, name: 'X' } }, photo('b')).props.sku).toBe(
      draft().props.sku,
    );
    expect(() => {
      draft().assertSameRequest(request);
    }).not.toThrow();
    expect(() => {
      draft().assertSameRequest({ ...request, photoIds: [2] });
    }).toThrow('another listing');
  });

  it.each([
    ['edit', ['draft', 'rejected', 'hidden', 'approved'], 'draft'],
    ['submit', ['draft', 'rejected'], 'review'],
    ['hide', ['draft', 'review', 'rejected', 'approved', 'published'], 'hidden'],
    ['approve', ['review'], 'approved'],
    ['reject', ['review'], 'rejected'],
  ] as const)('%s is possible from %j', (action, from, to) => {
    for (const status of ['draft', 'review', 'rejected', 'approved', 'published', 'hidden'] as const) {
      const listing = inStatus(status);
      const run = () => {
        if (action === 'edit') listing.edit(content, photo('b'), undefined);
        else if (action === 'submit') listing.submit();
        else if (action === 'hide') listing.hide();
        else listing.moderate(action);
      };
      if ((from as readonly ListingStatus[]).includes(status)) {
        run();
        expect(listing.props).toMatchObject({ status: to, version: 2 });
      } else {
        expect(run).toThrow('unavailable');
        expect(listing.props).toMatchObject({ status, version: 1 });
      }
    }
  });

  it('changes its stock only when the seller saw the current one', () => {
    expect(() => {
      draft().edit({ ...content, stock: 3 }, photo('a'), undefined);
    }).toThrow('stock changed');
    expect(() => {
      draft().edit({ ...content, stock: 3 }, photo('a'), 1);
    }).toThrow('stock changed');
    const listing = draft();
    listing.edit({ ...content, stock: 3 }, photo('a'), 2);
    expect(listing.props.stock).toBe(3);
  });

  it('of a used model shows one unit from three sides', () => {
    const sides = ['a', 'b', 'c'].map(photo);
    const used = { condition: 'preowned', stock: 1 } as const;
    expect(() => {
      assertShowsUnit(used, sides);
    }).not.toThrow();
    expect(() => {
      assertShowsUnit(used, [photo('a'), photo('b'), photo('b')]);
    }).toThrow('three distinct');
    expect(() => {
      assertShowsUnit({ ...used, stock: 2 }, sides);
    }).toThrow('three distinct');
    expect(() => {
      assertShowsUnit({ condition: 'new', stock: 9 }, [photo('a')]);
    }).not.toThrow();
  });
});

it('keeps an offer within what an admin reviewed', () => {
  const limits = { maxListings: 2, maxListingValueVnd: 200_000 };
  expect(() => {
    assertMayOffer(limits, content, 1);
  }).not.toThrow();
  expect(() => {
    assertMayOffer(limits, { ...content, stock: 3 }, 1);
  }).toThrow('listing value');
  expect(() => {
    assertMayOffer(limits, content, 2);
  }).toThrow('active-listing limit');
  expect(() => {
    assertStillWithinLimits(limits, content, 2);
  }).not.toThrow();
  expect(() => {
    assertStillWithinLimits(limits, content, 3);
  }).toThrow('no longer allow');
});

it('gives a product page the address the shop gives it today', async () => {
  expect(listingSlug('  Đồ chơi RG "Gundam" 1/144! ')).toBe('do-choi-rg-gundam-1-144');
  expect(listingSlug('ガンダム')).toBe('mo-hinh');
  await fc.assert(
    fc.property(fc.oneof(fc.string({ unit: 'grapheme' }), fc.string({ minLength: 80, maxLength: 120 })), (name) => {
      expect(listingSlug(name)).toBe(slugify(name) || 'mo-hinh');
    }),
  );
});

it('knows a picture by its first bytes', () => {
  expect(pictureExtension(Buffer.from('ffd8ffe0', 'hex'))).toBe('.jpg');
  expect(pictureExtension(Buffer.from('89504e470d0a1a0a00', 'hex'))).toBe('.png');
  expect(pictureExtension(Buffer.from('RIFF1234WEBPVP8 '))).toBe('.webp');
  for (const other of ['GIF89a', 'RIFF1234WAVE', '<svg/>', '']) expect(pictureExtension(Buffer.from(other))).toBeNull();
});
