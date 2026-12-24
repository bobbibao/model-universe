import { describe, expect, it } from 'vitest';
import { IGNORED_TABLES, MAPPED_TABLES, newColumnName, schemaOf } from '#database/load/mapping.js';

describe('the table and column mapping', () => {
  it('gives every table exactly one home', () => {
    expect(new Set(MAPPED_TABLES).size).toBe(MAPPED_TABLES.length);
    expect(MAPPED_TABLES.filter((table) => table in IGNORED_TABLES)).toEqual([]);
    expect(() => schemaOf('unknown_table')).toThrow('unknown_table');
  });

  it('names money and people as the new shop does', () => {
    expect(newColumnName('order', 'shippingFee')).toBe('shipping_fee_vnd');
    expect(newColumnName('return_request', 'processedBy')).toBe('processed_by_user_id');
    expect(newColumnName('product', 'imageUrl')).toBe('image_url');
  });
});
