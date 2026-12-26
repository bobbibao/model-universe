import { describe, expect, it } from 'vitest';
import { ADDRESS_MODES, normalizeAreaName, stripAreaPrefix } from '../../src/lib/address';

describe('address helpers', () => {
  it('exposes the supported address modes', () => {
    expect(ADDRESS_MODES).toEqual(['new', 'old']);
  });

  it('normalizes Vietnamese diacritics, đ, case, and extra spaces', () => {
    expect(normalizeAreaName('  Thành phố   Đà Nẵng  ')).toBe('thanh pho da nang');
    expect(normalizeAreaName('Quận 1')).toBe('quan 1');
  });

  it('strips Vietnamese administrative prefixes and leading zeros on numbers', () => {
    expect(stripAreaPrefix('Thành phố Hà Nội')).toBe('ha noi');
    expect(stripAreaPrefix('TP. Hồ Chí Minh')).toBe('ho chi minh');
    expect(stripAreaPrefix('Quận 01')).toBe('1');
    expect(stripAreaPrefix('Q1')).toBe('1');
    expect(stripAreaPrefix('Phường 05')).toBe('5');
  });
});
