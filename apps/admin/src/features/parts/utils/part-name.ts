const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
const wordsOf = (text: string): string[] => text.split(/[^\p{L}\p{M}\p{N}-]+/u).filter(Boolean);

/** The name of a part without what its category says: "Áo choàng Lữ Bố" among the "Áo choàng" is "Lữ Bố". */
export const nameWithout = (name: string, categoryName: string): string => {
  const known = new Set(wordsOf(categoryName).map(plain));
  return wordsOf(name)
    .filter((word) => !known.has(plain(word)))
    .join(' ');
};
