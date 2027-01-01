const wholeWords = (words: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'giu');

/** True of everything the shop sells, and written in the name of hardly anything. */
const KIND = wholeWords('mô hình|mo hinh|sản phẩm|san pham|đồ chơi|do choi|mẫu|kits?');
const CONDITION = wholeWords(
  '2 ?hand|second[ -]?hand|pre-?owned|đã qua sử dụng|da qua su dung|hàng cũ|hang cu|cũ|like ?new|hàng mới|hang moi|mới|new',
);

/**
 * What a model looks for, without the words that are true of the whole shop: "mô hình" with a price means every product
 * at that price. The words for a condition go only when the search filters by one.
 */
export const wordsToFind = (text: string | undefined, hasCondition: boolean): string | undefined => {
  const words = (text ?? '').normalize('NFC').replace(KIND, ' ');
  return (hasCondition ? words.replace(CONDITION, ' ') : words).replace(/\s+/g, ' ').trim() || undefined;
};
