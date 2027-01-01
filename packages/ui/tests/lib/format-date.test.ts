import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatIsoDateInTimeZone,
  formatMonthLabel,
  getVietnamClockParts,
  SHOP_TIME_ZONE,
} from '../../src/lib/index';

describe('format-date', () => {
  it('uses Asia/Ho_Chi_Minh as SHOP_TIME_ZONE', () => {
    expect(SHOP_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
  });

  describe('formatDate', () => {
    it('formats dates as dd/mm/yyyy in Asia/Ho_Chi_Minh across UTC day boundaries', () => {
      // 2026-09-05T18:30:00Z is 2026-09-06 01:30 in Ho Chi Minh City.
      const utcLateEvening = '2026-09-05T18:30:00Z';
      expect(formatDate(utcLateEvening)).toBe('06/09/2026');
      expect(formatDate(utcLateEvening, { locale: 'en' })).toBe('06/09/2026');
      expect(formatDate(utcLateEvening, { timeZone: 'UTC' })).toBe('05/09/2026');
      expect(formatDate(new Date(utcLateEvening).getTime())).toBe('06/09/2026');
    });

    it('returns an empty string for invalid dates', () => {
      expect(formatDate('')).toBe('');
      expect(formatDate('   ')).toBe('');
      expect(formatDate('not-a-date')).toBe('');
      expect(formatDate(new Date('invalid'))).toBe('');
      expect(formatDate(Number.NaN)).toBe('');
    });
  });

  describe('formatDateTime', () => {
    it('formats date and 24-hour HH:mm in Asia/Ho_Chi_Minh including midnight as 00:xx', () => {
      const afternoonUtc = new Date('2026-09-05T14:30:45Z');
      const formattedVi = formatDateTime(afternoonUtc, { locale: 'vi' });
      const formattedEn = formatDateTime(afternoonUtc, { locale: 'en' });
      expect(formattedVi).toContain('05/09/2026');
      expect(formattedVi).toContain('21:30');
      expect(formattedEn).toContain('05/09/2026');
      expect(formattedEn).toContain('21:30');

      const midnightVietnam = new Date('2026-09-05T17:05:00Z');
      expect(formatDateTime(midnightVietnam)).toContain('00:05');
      expect(formatDateTime(midnightVietnam)).toContain('06/09/2026');
      expect(formatDateTime('invalid')).toBe('');
    });
  });

  describe('formatIsoDateInTimeZone', () => {
    it('formats YYYY-MM-DD in the target time zone and returns empty string when invalid', () => {
      const utcLateEvening = '2026-09-05T18:30:00Z';
      expect(formatIsoDateInTimeZone(utcLateEvening)).toBe('2026-09-06');
      expect(formatIsoDateInTimeZone(utcLateEvening, 'UTC')).toBe('2026-09-05');
      expect(formatIsoDateInTimeZone('invalid-date')).toBe('');
    });
  });

  describe('formatMonthLabel', () => {
    it('formats YYYY-MM labels for Vietnamese and English charts', () => {
      expect(formatMonthLabel('2026-09', 'vi')).toBe('T9/2026');
      expect(formatMonthLabel('2026-09', 'en')).toBe('Sep 2026');
      expect(formatMonthLabel('2026-12', 'vi')).toBe('T12/2026');
      expect(formatMonthLabel('2026-12', 'en')).toBe('Dec 2026');
      expect(formatMonthLabel('invalid', 'vi')).toBe('invalid');
      expect(formatMonthLabel('2026-13', 'en')).toBe('2026-13');
    });
  });

  describe('getVietnamClockParts', () => {
    it('extracts numeric 24-hour clock parts and HH:mm:ss string in Asia/Ho_Chi_Minh', () => {
      expect(getVietnamClockParts(new Date('2026-09-05T14:30:45Z'))).toEqual({
        hour: 21,
        minute: 30,
        second: 45,
        clock: '21:30:45',
      });
      expect(getVietnamClockParts(new Date('2026-09-05T17:05:09Z'))).toEqual({
        hour: 0,
        minute: 5,
        second: 9,
        clock: '00:05:09',
      });
    });
  });
});
