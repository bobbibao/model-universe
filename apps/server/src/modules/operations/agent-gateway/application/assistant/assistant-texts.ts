/** What the assistant says without its model, in the language of the customer. */
export const ASSISTANT_TEXTS = {
  vi: {
    fallback: 'Mình có thể giúp bạn tìm mô hình, so sánh lựa chọn và chuẩn bị các thao tác. Bạn muốn bắt đầu từ đâu?',
    reviews: 'Đánh giá sản phẩm #{id}',
    policies: 'Hỗ trợ và chính sách cửa hàng',
    orders: 'Đơn hàng của bạn',
    wishlist: 'Danh sách yêu thích',
    pending: 'Chưa có thao tác nào được thực hiện: hãy xem lại và bấm xác nhận trên từng thẻ bên dưới.',
    dropped:
      'Mình chưa chuẩn bị được thao tác bạn yêu cầu vì thông tin không khớp dữ liệu cửa hàng, nên chưa có gì được ' +
      'gửi hay thay đổi. Bạn hãy thử lại hoặc thao tác trực tiếp trên trang.',
  },
  en: {
    fallback: 'I can find kits, compare options and prepare actions for you. Where would you like to start?',
    reviews: 'Reviews of product #{id}',
    policies: 'Shop support and policies',
    orders: 'Your orders',
    wishlist: 'Wishlist',
    pending: 'Nothing has been done yet: review and confirm each card below.',
    dropped:
      "I couldn't prepare the requested action because its details didn't match the shop's records, so nothing was " +
      'sent or changed. Please try again or use the page directly.',
  },
} as const;

export type AssistantLocale = keyof typeof ASSISTANT_TEXTS;
