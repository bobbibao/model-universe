// The quick tags a buyer can add to a review. A review stores the Vietnamese wording whatever the page's language, so
// reviews stay comparable; each page shows a known tag in its own language and any other tag as written.
export const REVIEW_QUICK_TAGS = [
  { vi: 'Chất lượng tuyệt vời', en: 'Excellent quality' },
  { vi: 'Đóng gói rất cẩn thận', en: 'Carefully packed' },
  { vi: 'Mô hình sắc nét chính hãng', en: 'Sharp, genuine model' },
  { vi: 'Giao hàng siêu nhanh', en: 'Very fast delivery' },
  { vi: 'Phục vụ chu đáo', en: 'Attentive service' },
  { vi: 'Đúng như mô tả', en: 'As described' },
  { vi: 'Rất đáng tiền', en: 'Great value' },
] as const;

export const reviewTagLabel = (tag: string, en: boolean) =>
  en ? (REVIEW_QUICK_TAGS.find((entry) => entry.vi === tag)?.en ?? tag) : tag;
