import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { productSlug } from '#common/domain/product-slug.js';
import { slugify } from './rules.js';

it('a product page has its address of today', async () => {
  await fc.assert(
    fc.property(fc.oneof(fc.string({ unit: 'grapheme' }), fc.string({ minLength: 80, maxLength: 120 })), (name) => {
      expect(productSlug(name)).toBe(slugify(name) || 'mo-hinh');
    }),
  );
});
