// Quick review tags are saved in Vietnamese, as reviews always were; the id picks the label to show.
export const QUICK_TAGS = [
  { id: 'quality', value: 'Chất lượng tuyệt vời' },
  { id: 'packing', value: 'Đóng gói rất cẩn thận' },
  { id: 'genuine', value: 'Mô hình sắc nét chính hãng' },
  { id: 'fast', value: 'Giao hàng siêu nhanh' },
  { id: 'service', value: 'Phục vụ chu đáo' },
  { id: 'asDescribed', value: 'Đúng như mô tả' },
  { id: 'value', value: 'Rất đáng tiền' },
] as const;

export const quickTagId = (value: string) => QUICK_TAGS.find((tag) => tag.value === value)?.id;
