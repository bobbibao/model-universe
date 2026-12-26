import { describe, expect, it } from 'vitest';
import { BANKS, bankNameOf } from '../src/index.js';

describe('the banks', () => {
  it('names a bank by its number, and none it does not know', () => {
    expect(bankNameOf('970436')).toBe('Vietcombank');
    expect(bankNameOf('970416')).toBe('ACB');
    expect(bankNameOf('000000')).toBeNull();
    expect(bankNameOf(null)).toBeNull();
  });

  it('lists every bank once, by name', () => {
    const names = BANKS.map(({ name }) => name);
    expect(names).toEqual([...names].sort((one, other) => one.localeCompare(other)));
    expect(new Set(names).size).toBe(names.length);
    expect(BANKS.every(({ bin }) => /^\d{6}$/.test(bin))).toBe(true);
    expect(BANKS.find(({ name }) => name === 'ACB')?.label).toBe('ACB · Ngân hàng TMCP Á Châu');
  });
});
