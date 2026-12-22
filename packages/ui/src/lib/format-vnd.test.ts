import { describe, expect, it } from 'vitest';
import {
  formatCompactCount,
  formatCompactVnd,
  formatVnd,
  normalizeWholeVnd,
  parseVndInput,
  splitVnd,
  UI_LOCALES,
} from './index';

describe('format-vnd', () => {
  it('exposes supported UI locales', () => {
    expect(UI_LOCALES).toEqual(['vi', 'en']);
  });

  describe('normalizeWholeVnd', () => {
    it('rounds finite numbers to whole VND integers and maps non-finite or -0 to 0', () => {
      expect(normalizeWholeVnd(1_880_000.6)).toBe(1_880_001);
      expect(normalizeWholeVnd(1_880_000.4)).toBe(1_880_000);
      expect(normalizeWholeVnd(-500.4)).toBe(-500);
      expect(normalizeWholeVnd(-0.2)).toBe(0);
      expect(Object.is(normalizeWholeVnd(-0), 0)).toBe(true);
      expect(normalizeWholeVnd(Number.NaN)).toBe(0);
      expect(normalizeWholeVnd(Number.POSITIVE_INFINITY)).toBe(0);
      expect(normalizeWholeVnd(Number.NEGATIVE_INFINITY)).toBe(0);
    });
  });

  describe('formatVnd and splitVnd', () => {
    it('formats whole VND in Vietnamese and splits trailing currency cleanly', () => {
      const formatted = formatVnd(1_880_000, 'vi');
      expect(formatted).toContain('1.880.000');
      expect(formatted).toContain('₫');
      expect(splitVnd(formatted)).toEqual({
        amount: '1.880.000',
        currency: '₫',
      });
    });

    it('formats whole VND in English and splits leading currency cleanly', () => {
      const formatted = formatVnd(1_880_000, 'en');
      expect(formatted).toBe('₫1,880,000');
      expect(splitVnd(formatted)).toEqual({
        amount: '1,880,000',
        currency: '₫',
      });
    });

    it('splits negative English VND and alternative VND/đ labels', () => {
      expect(splitVnd(formatVnd(-1_880_000, 'en'))).toEqual({
        amount: '-1,880,000',
        currency: '₫',
      });
      expect(splitVnd('250.000 VND')).toEqual({
        amount: '250.000',
        currency: '₫',
      });
      expect(splitVnd('250.000 đ')).toEqual({
        amount: '250.000',
        currency: '₫',
      });
      expect(splitVnd('1.880.000')).toEqual({
        amount: '1.880.000',
        currency: '',
      });
    });
  });

  describe('formatCompactVnd', () => {
    it('formats billions, millions, thousands, and small whole VND amounts by locale', () => {
      expect(formatCompactVnd(2_100_000_000, 'vi')).toBe('2,1 tỷ');
      expect(formatCompactVnd(2_100_000_000, 'en')).toBe('2.1 bn');
      expect(formatCompactVnd(1_500_000, 'vi')).toBe('1,5 tr');
      expect(formatCompactVnd(1_500_000, 'en')).toBe('1.5 m');
      expect(formatCompactVnd(12_500, 'vi')).toBe('12,5 k');
      expect(formatCompactVnd(12_500, 'en')).toBe('12.5 k');
      expect(formatCompactVnd(950, 'vi')).toBe('950');
      expect(formatCompactVnd(-1_500_000, 'vi')).toBe('-1,5 tr');
    });
  });

  describe('formatCompactCount', () => {
    it('formats marketplace sold counts with floor truncation at 1k+', () => {
      expect(formatCompactCount(0)).toBe('0');
      expect(formatCompactCount(999)).toBe('999');
      expect(formatCompactCount(1000, 'vi')).toBe('1k');
      expect(formatCompactCount(1234, 'vi')).toBe('1,2k');
      expect(formatCompactCount(1234, 'en')).toBe('1.2k');
      expect(formatCompactCount(1299, 'vi')).toBe('1,2k');
      expect(formatCompactCount(Number.NaN)).toBe('0');
    });
  });

  describe('parseVndInput', () => {
    it('extracts whole VND digits, returns null without digits, and caps at MAX_SAFE_INTEGER', () => {
      expect(parseVndInput('1.880.000 ₫')).toBe(1_880_000);
      expect(parseVndInput('₫1,880,000')).toBe(1_880_000);
      expect(parseVndInput('0')).toBe(0);
      expect(parseVndInput('-250.000')).toBe(250_000);
      expect(parseVndInput('')).toBeNull();
      expect(parseVndInput('   ')).toBeNull();
      expect(parseVndInput('₫ VND')).toBeNull();
      expect(parseVndInput('999999999999999999999')).toBe(Number.MAX_SAFE_INTEGER);
    });
  });
});
