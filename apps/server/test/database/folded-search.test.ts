import { expect, it } from 'vitest';
import { containsPattern, FOLD_FROM, FOLD_TO, foldSearch } from '#database/folded-search.js';

it('folds every Vietnamese letter to one plain letter, so translate() keeps the text aligned', () => {
  expect(Array.from(FOLD_FROM)).toHaveLength(FOLD_TO.length);
  expect(FOLD_FROM).toBe(FOLD_FROM.normalize('NFC'));
  expect(FOLD_TO).toMatch(/^[a-z]+$/);
  const fold = (text: string) =>
    Array.from(text.toLowerCase(), (letter) =>
      FOLD_FROM.includes(letter) ? FOLD_TO[FOLD_FROM.indexOf(letter)] : letter,
    ).join('');
  expect(fold('Tăng Thảo Trang')).toBe('tang thao trang');
  expect(fold('BẠCH HỔ Đỏ')).toBe('bach ho do');
  expect(fold(FOLD_FROM.toUpperCase())).toBe(FOLD_TO);
});

it('folds the typed text the same way, decomposed input included', () => {
  expect(foldSearch('  Tăng   Thảo ')).toBe('tang thao');
  expect(foldSearch('Bạch Hổ'.normalize('NFD'))).toBe('bach ho');
  expect(foldSearch('ĐỨC')).toBe('duc');
});

it('searches typed wildcards literally', () => {
  expect(containsPattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
});
