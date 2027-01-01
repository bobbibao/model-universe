/** Without Vietnamese accents: people type "Ngao Binh" for "Ngao Bính". */
export const withoutAccents = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036F]/g, '')
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D');

/** Small letters without accents, one space between words. Hyphens and slashes stay: "MNP-XH03", "1/100". */
export const plainText = (text: string): string =>
  withoutAccents(text)
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}/-]+/gu, ' ')
    .trim();

/** Only letters and digits: "MNP-XH03" and "mnp xh03", or "Ao Bing" and "aobing", are the same. */
export const compactText = (text: string): string =>
  withoutAccents(text)
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/g, '');

export const wordsOf = (text: string): string[] =>
  plainText(text)
    .split(/[\s-]+/)
    .filter((word) => compactText(word));
