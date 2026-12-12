// What the storefront shows of a buyer review outside the product page (home strip, structured data).
export type PublicReview = {
  id: number;
  rating: number;
  title: string;
  content: string | null;
  tags: string[];
  createdAt: string;
  author: string;
  product: { id: number; name: string; slug: string | null; imageUrl: string | null; brandName: string | null };
};

const capitalize = (word: string) => (word ? word[0].toLocaleUpperCase('vi') + word.slice(1) : word);

// A reviewer as the public sees them: the given name and the family initial ("Cường T."), never the full name.
// Vietnamese names are stored "family middle given" (lastName then firstName).
export const reviewerName = (fullName: string | null | undefined, fallback = 'Khách hàng'): string => {
  const words = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return fallback;
  if (words.length === 1) return capitalize(words[0].toLocaleLowerCase('vi'));
  const given = capitalize(words[words.length - 1].toLocaleLowerCase('vi'));
  return `${given} ${words[0][0].toLocaleUpperCase('vi')}.`;
};
