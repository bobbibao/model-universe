import { FOLD_FROM, FOLD_TO, containsPattern, escapeLike, foldSearch } from '../../src/shared/server/utils/FoldedSearch';

describe('accent-free staff search', () => {
  test('every Vietnamese letter folds to one plain letter, so translate() keeps the text aligned', () => {
    expect([...FOLD_FROM]).toHaveLength(FOLD_TO.length);
    expect(FOLD_FROM).toBe(FOLD_FROM.normalize('NFC'));
    expect(FOLD_TO).toMatch(/^[a-z]+$/);
    const fold = (text: string) => [...text].map((c) => (FOLD_FROM.includes(c) ? FOLD_TO[FOLD_FROM.indexOf(c)] : c)).join('').toLowerCase();
    expect(fold('Tăng Thảo Trang')).toBe('tang thao trang');
    expect(fold('BẠCH HỔ Đỏ')).toBe('bach ho do');
  });
  test('the typed text is folded the same way, including decomposed input', () => {
    expect(foldSearch('  Tăng   Thảo ')).toBe('tang thao');
    expect(foldSearch('Bạch Hổ'.normalize('NFD'))).toBe('bach ho');
    expect(foldSearch('ĐỨC')).toBe('duc');
  });
  test('LIKE wildcards typed by staff are searched literally', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
    expect(containsPattern('%')).toBe('%\\%%');
  });
});
