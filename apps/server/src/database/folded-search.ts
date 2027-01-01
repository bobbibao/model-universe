import { col, fn, Op, where, type WhereOptions } from 'sequelize';

// People search names the way they type them: "Tăng Thảo Trang", "tang thao" or "bach ho" all find the same row.
// The database has no unaccent extension, so translate() folds the Vietnamese letters in the query.
const ACCENTED = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';

const removeMarks = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');

export const FOLD_FROM = ACCENTED;
export const FOLD_TO = removeMarks(FOLD_FROM);

/** What the person typed, folded the same way: no marks, lower case, single spaces. */
export const foldSearch = (text: string): string => removeMarks(text).toLowerCase().replace(/\s+/g, ' ').trim();

/** For LIKE, which would read a typed "%" or "_" as a wildcard. */
export const containsPattern = (text: string): string => `%${text.replace(/[\\%_]/g, String.raw`\$&`)}%`;

/**
 * These columns, joined by a space, contain `search`, whatever its case and marks. Small letters first: translate()
 * compares every letter with its whole list, and most of the time of a search went there.
 */
export const foldedContains = (columns: readonly string[], search: string): WhereOptions =>
  where(
    fn('translate', fn('lower', fn('concat_ws', ' ', ...columns.map((column) => col(column)))), FOLD_FROM, FOLD_TO),
    {
      [Op.like]: containsPattern(foldSearch(search)),
    },
  );
