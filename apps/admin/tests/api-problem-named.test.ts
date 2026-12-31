import { describe, expect, it } from 'vitest';
import { ApiProblem, problemMessage, RefusedTogether } from '../src/lib/api/api-problem';

const refused = (count: number) =>
  new ApiProblem(new Response(null, { status: 409 }), {
    error: '-',
    code: 'conflict',
    reason: 'BULK_PRODUCT_BLOCKED',
    details: Array.from({ length: count }, (_, index) => ({
      path: `items.${index}`,
      message: '-',
      reason: index === 0 ? 'PRODUCT_MERGED' : 'SOMETHING_NEW',
    })),
  });
const linesOf = (count: number) =>
  problemMessage(new RefusedTogether('Vì:', 'sản phẩm', refused(count), (index) => `#${index}`)).split('\n');

describe('a change to many that was refused', () => {
  it('names each with its reason', () => {
    expect(linesOf(1)).toEqual(['Vì:', '#0: Sản phẩm này đã gộp vào sản phẩm khác.']);
  });

  it('names five and counts the others', () => {
    const lines = linesOf(8);
    expect(lines).toHaveLength(7);
    expect(lines.at(-1)).toBe('… và 3 sản phẩm khác.');
    expect(linesOf(5)).toHaveLength(6);
  });
});
