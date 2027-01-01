import { describe, expect, it } from 'vitest';
import { differences } from '../src/recording/differences.ts';

describe('differences', () => {
  it('finds nothing in equal answers', () => {
    expect(differences({ a: [1, { b: null }] }, { a: [1, { b: null }] })).toEqual([]);
  });

  it('names each value that differs, is missing or is new', () => {
    expect(differences({ total: 100, old: true, rows: [1, 2] }, { total: 101, added: 1, rows: [1] })).toEqual([
      'total: expected 100, got 101',
      'old: expected true, got nothing',
      'rows: expected 2 items, got 1',
      'added: expected nothing, got 1',
    ]);
  });

  it('tells a number from the same digits as text', () => {
    expect(differences({ amountVnd: 100 }, { amountVnd: '100' })).toHaveLength(1);
  });
});
