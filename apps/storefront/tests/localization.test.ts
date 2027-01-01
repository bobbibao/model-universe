import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import en from '@/i18n/messages/en.json';
import vi from '@/i18n/messages/vi.json';

const VIETNAMESE_LETTER =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]/;
const ALLOWED_EN_PROPER_NAMES = ['Lê Đức Thọ', 'An Hội Đông', 'Gò Vấp', 'Vũ Trụ Mô Hình'];

function flattenMessages(dictionary: Record<string, unknown>, prefix = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(dictionary).flatMap(([key, value]) =>
      typeof value === 'string'
        ? [[`${prefix}${key}`, value]]
        : Object.entries(flattenMessages(value as Record<string, unknown>, `${prefix}${key}.`)),
    ),
  );
}

function argumentsIn(message: string): string[] {
  return [...new Set([...message.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)(?:,|\})/g)].map((match) => match[1] ?? ''))]
    .filter(Boolean)
    .sort();
}

describe('storefront localization dictionaries', () => {
  test('Vietnamese and English expose matching keys and interpolation arguments', () => {
    const english = flattenMessages(en);
    const vietnamese = flattenMessages(vi);
    expect(Object.keys(vietnamese).sort()).toEqual(Object.keys(english).sort());
    for (const [key, message] of Object.entries(english)) {
      const viMessage = vietnamese[key] ?? '';
      expect({ key, arguments: argumentsIn(viMessage) }).toEqual({ key, arguments: argumentsIn(message) });
      expect(viMessage.trim()).not.toBe('');
      expect(message.trim()).not.toBe('');
    }
  });

  test.each([
    ['en', en],
    ['vi', vi],
  ])('%s: no message key contains a dot', (_, dictionary) => {
    const findDotted = (value: Record<string, unknown>, path = ''): string[] =>
      Object.entries(value).flatMap(([key, child]) => [
        ...(key.includes('.') ? [`${path}${key}`] : []),
        ...(child && typeof child === 'object' ? findDotted(child as Record<string, unknown>, `${path}${key}/`) : []),
      ]);
    expect(findDotted(dictionary)).toEqual([]);
  });

  test('English messages contain no untranslated Vietnamese text', () => {
    const leaks = Object.entries(flattenMessages(en)).flatMap(([key, message]) => {
      const withoutProperNames = ALLOWED_EN_PROPER_NAMES.reduce((text, name) => text.replaceAll(name, ''), message);
      return VIETNAMESE_LETTER.test(withoutProperNames) ? [`${key}: ${message}`] : [];
    });
    expect(leaks).toEqual([]);
  });

  test('product placeholder SVG contains no hardcoded Vietnamese text', () => {
    const svg = readFileSync(join(process.cwd(), 'public/images/store/product-placeholder.svg'), 'utf8');
    expect(svg).not.toContain('Chưa có ảnh');
    expect(VIETNAMESE_LETTER.test(svg)).toBe(false);
  });
});
