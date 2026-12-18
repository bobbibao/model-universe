import { SERVICE_FACTS } from './serviceFacts';

// The service FAQ shown on /services; the page's FAQPage data is built from the same list so both always match.
export interface FaqItem {
  id: string;
  category: 'buyback' | 'pawn' | 'hold' | 'valuation';
  question: string;
  answer: string;
  badge: string;
  // The same question in English, for /en; the Vietnamese fields stay the source.
  en?: { badge: string; question: string; answer: string };
}

// The questions each service page shows under its form (by id, in reading order).
const SERVICE_QUESTIONS = {
  sell: ['buyback-flow', 'valuation-criteria', 'imperfect-models', 'payout-speed', 'cancel-policy', 'remote-shipping'],
  trade: ['valuation-criteria', 'imperfect-models', 'remote-shipping'],
  pawn: ['pawn-safety', 'remote-shipping'],
} as const;
export type ServiceWithQuestions = keyof typeof SERVICE_QUESTIONS;
export const faqForService = (service: ServiceWithQuestions, en = false): FaqItem[] =>
  localizeFaq(
    SERVICE_QUESTIONS[service].map((id) => FAQ_LIST.find((item) => item.id === id)!),
    en,
  );

// The list in the page's language: on /en each item's English text replaces the Vietnamese.
export const localizeFaq = (items: FaqItem[], en: boolean): FaqItem[] =>
  en ? items.map((item) => (item.en ? { ...item, ...item.en } : item)) : items;

export const FAQ_LIST: FaqItem[] = [
  {
    id: 'buyback-flow',
    category: 'buyback',
    badge: 'Thu mua',
    question: 'Quy trình gửi yêu cầu thu mua mô hình diễn ra như thế nào?',
    answer:
      'Quy trình gồm 4 bước: 1) Điền thông tin và tải ảnh chụp mô hình qua form online; 2) Nhận Báo giá sơ bộ trong vòng 2-4 giờ; 3) Mang mô hình đến showroom hoặc gửi qua bưu điện/shipper; 4) Chuyên viên kiểm tra thực tế và chuyển khoản thanh toán trong 15-30 phút sau khi chốt giá.',
    en: {
      badge: 'Buyback',
      question: 'How does a buyback request work?',
      answer:
        'There are 4 steps: 1) Fill in the details and upload photos of the model with the online form; 2) Get a first quote within 2-4 hours; 3) Bring the model to the showroom or send it by post or courier; 4) Our specialist inspects it in person and pays by bank transfer within 15-30 minutes once the price is agreed.',
    },
  },
  {
    id: 'valuation-criteria',
    category: 'valuation',
    badge: 'Định giá',
    question: 'Định giá thu mua mô hình dựa trên những tiêu chí nào?',
    answer:
      'Định giá dựa trên 5 tiêu chí rõ ràng: Độ nguyên vẹn của phụ kiện & vũ khí; Tình trạng khớp và nhựa (khớp lỏng, gãy chốt, dán keo); Tình trạng hộp & sách hướng dẫn; Mức độ hoàn thiện (nguyên bản, ráp chay, kẻ lằn, sơn dặm hay sơn toàn phần); và giá thị trường thực tế của kit.',
    en: {
      badge: 'Valuation',
      question: "How is a model's buyback price set?",
      answer:
        "The price follows 5 clear criteria: whether parts and weapons are complete; the state of joints and plastic (loose joints, broken pegs, glue); the box and manual; the level of finish (original, snap-built, panel-lined, touched-up or fully painted); and the kit's real market price.",
    },
  },
  {
    id: 'hold-policy',
    category: 'hold',
    badge: 'Giữ hàng',
    question: 'Dịch vụ Giữ mô hình (Hold / Reservation) hoạt động ra sao? Cọc bao nhiêu?',
    // Numbers from the hold rules (src/shared/reservation.ts): the old text said 15-90 days, which the shop never applied.
    answer: `Bạn cọc từ ${SERVICE_FACTS.holdMinPercent}% tiền hàng để giữ mô hình; thời hạn giữ từ ${SERVICE_FACTS.holdMinDays} đến ${SERVICE_FACTS.holdMaxDays} ngày tuỳ mức cọc (cọc càng cao, giữ càng lâu). Sản phẩm được giữ riêng cho bạn và không bán cho khách hàng khác trong thời hạn giữ. Bạn có thể thanh toán phần còn lại bất kỳ lúc nào để nhận hàng; shop không tự tịch thu cọc.`,
    en: {
      badge: 'Holds',
      question: 'How do model holds (reservations) work? How much is the deposit?',
      answer: `You pay a deposit from ${SERVICE_FACTS.holdMinPercent}% of the price to hold a model; the hold lasts ${SERVICE_FACTS.holdMinDays} to ${SERVICE_FACTS.holdMaxDays} days depending on the deposit (the higher the deposit, the longer the hold). The item is kept for you alone and not sold to anyone else during the hold. You can pay the rest at any time to collect it; the shop never keeps the deposit on its own.`,
    },
  },
  {
    id: 'pawn-safety',
    category: 'pawn',
    badge: 'Cầm cố',
    question: 'Dịch vụ Cầm đồ mô hình có bảo quản an toàn không? Biểu phí ra sao?',
    answer:
      'Mô hình được lưu giữ trong tủ chống ẩm chuyên dụng với camera giám sát 24/7 và niêm phong có chữ ký hai bên. Phí dịch vụ 0.3%/ngày, minh bạch, không phụ phí ẩn. Bạn có thể chuộc lại mô hình bất cứ lúc nào trong thời hạn hợp đồng.',
    en: {
      badge: 'Pawn',
      question: 'Are pawned models stored safely? What are the fees?',
      answer:
        'Models are kept in dedicated dry cabinets under 24/7 camera surveillance, with a seal signed by both sides. The service fee is 0.3% per day, clear and with no hidden charges. You can redeem your model at any time within the contract term.',
    },
  },
  {
    id: 'imperfect-models',
    category: 'buyback',
    badge: 'Thu mua',
    question: 'Mô hình bị gãy, dán keo, thiếu phụ kiện hoặc mất hộp shop có nhận không?',
    answer:
      'Có. Model Universe nhận thu mua cả mô hình 2hand, ráp dở, thiếu part hoặc không hộp. Hệ thống có bảng đối chiếu khấu trừ cụ thể theo từng lỗi thực tế để đưa ra mức giá hợp lý nhất.',
    en: {
      badge: 'Buyback',
      question: 'Do you buy models that are broken, glued, missing parts or boxless?',
      answer:
        'Yes. Model Universe buys pre-owned, part-built, incomplete or boxless models. We use a set deduction table for each actual flaw to reach the fairest price.',
    },
  },
  {
    id: 'payout-speed',
    category: 'valuation',
    badge: 'Thanh toán',
    question: 'Thời gian giải ngân tiền thu mua là bao lâu? Nhận tiền qua đâu?',
    answer:
      'Sau khi bạn xác nhận đồng ý với báo giá kiểm tra thực tế, tiền sẽ được chuyển khoản nhanh 24/7 qua VietQR trong 15-30 phút hoặc nhận tiền mặt trực tiếp tại showroom.',
    en: {
      badge: 'Payment',
      question: 'How soon am I paid for a buyback, and how?',
      answer:
        'Once you accept the price from the in-person inspection, we pay by fast 24/7 VietQR bank transfer within 15-30 minutes, or in cash at the showroom.',
    },
  },
  {
    id: 'cancel-policy',
    category: 'buyback',
    badge: 'Hủy yêu cầu',
    question: 'Tôi có thể hủy yêu cầu thu mua giữa chừng được không?',
    answer:
      'Có. Bạn có quyền hủy yêu cầu bất kỳ lúc nào trước khi ký biên bản chuyển quyền sở hữu. Nếu mô hình đã gửi đến showroom mà bạn đổi ý, shop sẽ hoàn trả nguyên vẹn mô hình cho bạn.',
    en: {
      badge: 'Cancelling',
      question: 'Can I cancel a buyback request part-way?',
      answer:
        'Yes. You can cancel at any time before signing the transfer of ownership. If the model has already reached the showroom and you change your mind, the shop returns it to you intact.',
    },
  },
  {
    id: 'remote-shipping',
    category: 'valuation',
    badge: 'Giao nhận',
    question: 'Shop có hỗ trợ nhận mô hình từ xa qua bưu điện hoặc shipper không?',
    answer:
      'Có. Khách hàng ngoài TP.HCM có thể gửi bưu kiện qua Viettel Post, GHTK, VNPost hoặc các đơn vị chuyển phát nhanh. Kỹ thuật viên sẽ quay video khui hộp đối chiếu và cập nhật hình ảnh kiểm tra trực tiếp lên trang tra cứu.',
    en: {
      badge: 'Shipping',
      question: 'Can I send my model from afar by post or courier?',
      answer:
        'Yes. Customers outside Ho Chi Minh City can send a parcel with Viettel Post, GHTK, VNPost or any express courier. Our technician films the unboxing for comparison and posts the inspection photos straight to your tracking page.',
    },
  },
];
