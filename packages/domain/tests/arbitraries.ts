import * as fc from 'fast-check';

/** Whole VND up to the largest amount a shop column holds. */
export const vnd = fc.integer({ min: 0, max: 2_147_483_647 });

const linesOf = (valueVnd: fc.Arbitrary<number>) =>
  fc.uniqueArray(fc.record({ id: fc.integer({ min: 1, max: 1_000_000 }), valueVnd }), {
    selector: (line) => line.id,
    minLength: 1,
    maxLength: 12,
  });

/** Lines with unique ids; half of them have tiny values, so that equal remainders (ties) are common. */
export const allocationLines = fc.oneof(linesOf(vnd), linesOf(fc.integer({ min: 0, max: 3 })));
