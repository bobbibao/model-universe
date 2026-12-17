import { Op, fn, where } from 'sequelize';
import type { Utils, WhereOptions } from 'sequelize';
import { removeDiacritics } from '../../search/textNormalizer';

// Staff search names the way they type them: "Tăng Thảo Trang", "tang thao" or "bach ho" all find the same row.
// Postgres here has no unaccent extension, so the Vietnamese letters are folded with translate() in the query.
const ACCENTED = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ';
export const FOLD_FROM = ACCENTED + ACCENTED.toUpperCase();
export const FOLD_TO = removeDiacritics(FOLD_FROM).toLowerCase();

// What the person typed, folded the same way: no marks, lower case, single spaces.
export const foldSearch = (value: string) => removeDiacritics(value.normalize('NFC')).toLowerCase().replace(/\s+/g, ' ').trim();

// LIKE treats % and _ as wildcards; a typed "%" should look for a percent sign, not list every row.
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

export const containsPattern = (value: string) => `%${escapeLike(value)}%`;

// `expression` contains `search`, ignoring case and Vietnamese marks.
export const foldedContains = (expression: Utils.Col | Utils.Fn | Utils.Literal, search: string): WhereOptions =>
  where(fn('lower', fn('translate', expression, FOLD_FROM, FOLD_TO)), { [Op.like]: containsPattern(foldSearch(search)) });
