import { describe, expect, it } from 'vitest';
import { settleTies } from '../src/recording/settle-ties.ts';

const PENDING = '/api/reviews/pending';

describe('settleTies', () => {
  it('orders only the items that the shop itself leaves unordered', () => {
    const rows = [
      { orderId: 9, productName: 'B' },
      { orderId: 9, productName: 'A' },
      { orderId: 3, productName: 'C' },
    ];
    expect(settleTies({ data: rows }, PENDING)).toEqual({ data: [rows[1], rows[0], rows[2]] });
    expect(settleTies({ data: [rows[2], rows[0]] }, PENDING)).toEqual({ data: [rows[2], rows[0]] });
  });

  it('leaves every other list as it came', () => {
    const data = [
      { orderId: 9, productName: 'B' },
      { orderId: 9, productName: 'A' },
    ];
    expect(settleTies({ data }, '/api/orders')).toEqual({ data });
  });
});
