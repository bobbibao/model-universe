import type { IconName } from '@mu/ui';

// Exact service facts from apps/web-ecommerce rules (buyback-pricing, pawn-rules, reservation).
export const SERVICE_FACTS = {
  sellMaxPercent: 83,
  pawnPercent: 50,
  holdMinPercent: 20,
  holdMinDays: 10,
  holdMaxDays: 45,
} as const;

export type CollectorServiceKey = 'sell' | 'trade' | 'pawn' | 'partner' | 'reserve' | 'loyalty';

export interface ICollectorServiceMeta {
  readonly key: CollectorServiceKey;
  readonly iconName: IconName;
  readonly route: string;
}

export const ALL_SERVICES: readonly ICollectorServiceMeta[] = [
  { key: 'sell', iconName: 'bag', route: '/services/sell' },
  { key: 'trade', iconName: 'exchange', route: '/services/trade' },
  { key: 'pawn', iconName: 'shield', route: '/services/pawn' },
  { key: 'partner', iconName: 'users', route: '/services/partner' },
  { key: 'reserve', iconName: 'calendar', route: '/services/reserve' },
  { key: 'loyalty', iconName: 'spark', route: '/services/loyalty' },
] as const;

export const COLLECTOR_SERVICES: readonly ICollectorServiceMeta[] = ALL_SERVICES.filter(
  (service) => service.key !== 'loyalty',
);

type FaqCategory = 'buyback' | 'pawn' | 'hold' | 'valuation';

interface IServiceFaqTranslation {
  readonly badge: string;
  readonly question: string;
  readonly answer: string;
}

export interface IServiceFaqItem {
  readonly id: string;
  readonly category: FaqCategory;
  readonly badge: string;
  readonly question: string;
  readonly answer: string;
  readonly en?: IServiceFaqTranslation | undefined;
}

export const FAQ_LIST: readonly IServiceFaqItem[] = [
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
] as const;

const SERVICE_QUESTIONS = {
  sell: ['buyback-flow', 'valuation-criteria', 'imperfect-models', 'payout-speed', 'cancel-policy', 'remote-shipping'],
  trade: ['valuation-criteria', 'imperfect-models', 'remote-shipping'],
  pawn: ['pawn-safety', 'remote-shipping'],
} as const;

export type ServiceWithQuestions = keyof typeof SERVICE_QUESTIONS;

export const localizeFaq = (items: readonly IServiceFaqItem[], isEn: boolean): IServiceFaqItem[] =>
  isEn ? items.map((item) => (item.en ? { ...item, ...item.en } : item)) : [...items];

export const faqForService = (service: ServiceWithQuestions, isEn = false): IServiceFaqItem[] => {
  const matched: IServiceFaqItem[] = [];
  for (const id of SERVICE_QUESTIONS[service]) {
    const found = FAQ_LIST.find((item) => item.id === id);
    if (found) matched.push(found);
  }
  return localizeFaq(matched, isEn);
};

interface IServiceStep {
  readonly id: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly descriptionVi: string;
  readonly descriptionEn: string;
}

export interface IServiceDetailContent {
  readonly key: CollectorServiceKey;
  readonly headlineVi: string;
  readonly headlineEn: string;
  readonly leadVi: string;
  readonly leadEn: string;
  readonly highlightVi: string;
  readonly highlightEn: string;
  readonly steps: readonly IServiceStep[];
}

export const SERVICE_DETAILS: Record<CollectorServiceKey, IServiceDetailContent> = {
  sell: {
    key: 'sell',
    headlineVi: 'Thu mua mô hình lắp ráp',
    headlineEn: 'Sell your model kits',
    leadVi:
      'Nhận thu mua Gunpla, Mecha và kit Trung Quốc New & 2hand, kể cả đã ráp, ráp dở, thiếu hộp hoặc thiếu phụ kiện.',
    leadEn:
      'We buy new and pre-owned Gunpla, mecha and Chinese model kits, including built, part-built, boxless or incomplete kits.',
    highlightVi: `Lên tới ${SERVICE_FACTS.sellMaxPercent}% giá bán lại · Giải ngân trong 15–30 phút`,
    highlightEn: `Up to ${SERVICE_FACTS.sellMaxPercent}% of resale price · Paid in 15–30 minutes`,
    steps: [
      {
        id: 'sell-1',
        titleVi: 'Gửi ảnh & tình trạng',
        titleEn: 'Share photos & condition',
        descriptionVi: 'Nhắn Zalo hoặc gửi danh sách kit, ảnh chụp phụ kiện và hộp.',
        descriptionEn: 'Message Zalo with your kit list, photos of accessories and box.',
      },
      {
        id: 'sell-2',
        titleVi: 'Nhận báo giá sơ bộ',
        titleEn: 'Receive initial quote',
        descriptionVi: 'Chuyên viên báo mức giá dự kiến trong vòng 2–4 giờ làm việc.',
        descriptionEn: 'Our specialist sends an estimated offer within 2–4 hours.',
      },
      {
        id: 'sell-3',
        titleVi: 'Kiểm tra & chốt giá',
        titleEn: 'Inspect & confirm',
        descriptionVi: 'Mang trực tiếp đến showroom Gò Vấp hoặc gửi bưu điện có quay video mở hộp.',
        descriptionEn: 'Visit our Go Vap showroom or ship by courier with filmed unboxing.',
      },
      {
        id: 'sell-4',
        titleVi: 'Thanh toán ngay',
        titleEn: 'Fast payout',
        descriptionVi: 'Chuyển khoản VietQR 24/7 hoặc tiền mặt trong 15–30 phút.',
        descriptionEn: '24/7 VietQR bank transfer or cash within 15–30 minutes.',
      },
    ],
  },
  trade: {
    key: 'trade',
    headlineVi: 'Trade & thu cũ đổi mới mô hình',
    headlineEn: 'Trade and swap model kits',
    leadVi: 'Định giá mô hình cũ minh bạch và bù chênh lệch linh hoạt để nâng cấp sang mẫu bạn đang săn tìm.',
    leadEn: 'Transparent valuation for your current kit so you only top up the difference for your next build.',
    highlightVi: 'Định giá minh bạch · Bù chênh lệch linh hoạt',
    highlightEn: 'Clear valuation · Flexible top-up',
    steps: [
      {
        id: 'trade-1',
        titleVi: 'Chọn mẫu muốn đổi',
        titleEn: 'Pick your target kit',
        descriptionVi: 'Chọn sản phẩm trong cửa hàng và gửi ảnh mô hình bạn muốn trao đổi.',
        descriptionEn: 'Choose a kit from our catalog and send photos of the kit you want to trade.',
      },
      {
        id: 'trade-2',
        titleVi: 'Báo chênh lệch rõ ràng',
        titleEn: 'Clear difference quote',
        descriptionVi: 'Shop định giá mô hình cũ và tính chính xác phần bù hoặc hoàn chênh lệch.',
        descriptionEn: 'We value your kit and calculate the exact top-up or balance.',
      },
      {
        id: 'trade-3',
        titleVi: 'Giao đổi & nhận kit mới',
        titleEn: 'Swap & collect',
        descriptionVi: 'Hoàn tất tại showroom hoặc gửi chuyển phát hai chiều toàn quốc.',
        descriptionEn: 'Complete at the showroom or via two-way courier nationwide.',
      },
    ],
  },
  pawn: {
    key: 'pawn',
    headlineVi: 'Cầm cố mô hình theo thỏa thuận',
    headlineEn: 'Pawn loans on model kits',
    leadVi: 'Giải ngân theo thỏa thuận hợp đồng rõ ràng, lưu giữ mô hình trong tủ chống ẩm có camera giám sát 24/7.',
    leadEn:
      'Clear written contract and 24/7 monitored dry-cabinet storage while you keep ownership of your collection.',
    highlightVi: `Định mức ${SERVICE_FACTS.pawnPercent}% giá bán lại · Phí 0.3%/ngày`,
    highlightEn: `${SERVICE_FACTS.pawnPercent}% of resale value · 0.3%/day fee`,
    steps: [
      {
        id: 'pawn-1',
        titleVi: 'Định giá & đề xuất hạn mức',
        titleEn: 'Valuation & loan offer',
        descriptionVi: 'Gửi ảnh mô hình để nhận hạn mức dự kiến theo giá thị trường.',
        descriptionEn: 'Share kit photos to receive a clear valuation and loan limit.',
      },
      {
        id: 'pawn-2',
        titleVi: 'Niêm phong & ký hợp đồng',
        titleEn: 'Seal & sign agreement',
        descriptionVi: 'Kiểm tra chi tiết, ký niêm phong hai bên và lưu tủ chống ẩm.',
        descriptionEn: 'Joint inspection, dual-signed seal and dry-cabinet storage.',
      },
      {
        id: 'pawn-3',
        titleVi: 'Chuộc lại bất cứ lúc nào',
        titleEn: 'Redeem anytime in term',
        descriptionVi: 'Nhận lại nguyên vẹn mô hình khi thanh toán trong thời hạn hợp đồng.',
        descriptionEn: 'Retrieve your kit intact whenever you settle within the term.',
      },
    ],
  },
  reserve: {
    key: 'reserve',
    headlineVi: 'Giữ hàng mô hình (Hold / Reservation)',
    headlineEn: 'Hold a model kit',
    leadVi: 'Đặt cọc giữ riêng mẫu hiếm hoặc 2hand độc bản để không lo bị bán mất trước ngày nhận lương.',
    leadEn: 'Reserve a rare or one-of-a-kind pre-owned kit with a deposit so nobody else buys it.',
    highlightVi: `Cọc từ ${SERVICE_FACTS.holdMinPercent}% · Giữ ${SERVICE_FACTS.holdMinDays}–${SERVICE_FACTS.holdMaxDays} ngày`,
    highlightEn: `Deposit from ${SERVICE_FACTS.holdMinPercent}% · Held ${SERVICE_FACTS.holdMinDays}–${SERVICE_FACTS.holdMaxDays} days`,
    steps: [
      {
        id: 'reserve-1',
        titleVi: 'Chọn mẫu cần giữ',
        titleEn: 'Choose a kit to hold',
        descriptionVi: 'Chọn sản phẩm còn hàng và mức cọc phù hợp với thời hạn giữ mong muốn.',
        descriptionEn: 'Select an in-stock kit and the deposit tier matching your hold window.',
      },
      {
        id: 'reserve-2',
        titleVi: 'Chuyển khoản tiền cọc',
        titleEn: 'Transfer the deposit',
        descriptionVi: 'Hệ thống khóa tồn kho riêng cho bạn ngay khi xác nhận cọc.',
        descriptionEn: 'The kit is locked exclusively for you as soon as the deposit is confirmed.',
      },
      {
        id: 'reserve-3',
        titleVi: 'Thanh toán phần còn lại',
        titleEn: 'Pay the balance & collect',
        descriptionVi: 'Chốt đơn giao COD hoặc ghé showroom nhận hàng bất kỳ lúc nào trong hạn.',
        descriptionEn: 'Complete the balance for delivery or showroom pickup anytime before expiry.',
      },
    ],
  },
  loyalty: {
    key: 'loyalty',
    headlineVi: 'Hội viên Collector Club',
    headlineEn: 'Collector Club Membership',
    leadVi: 'Tích điểm trên mỗi đơn hàng hoàn tất, đổi voucher và nhận thêm chiết khấu theo hạng thành viên.',
    leadEn: 'Earn points on every completed order, trade points for vouchers and unlock tier discounts.',
    highlightVi: '1 điểm mỗi 40.000 ₫ · Chiết khấu thêm tới 2% theo hạng',
    highlightEn: '1 point per 40,000 VND · Up to 2% extra tier perk',
    steps: [
      {
        id: 'loyalty-1',
        titleVi: 'Tích điểm tự động',
        titleEn: 'Automatic points',
        descriptionVi: 'Điểm được cộng sau mỗi đơn hàng hoàn tất và nhiệm vụ thành viên.',
        descriptionEn: 'Points accrue automatically on completed orders and member milestones.',
      },
      {
        id: 'loyalty-2',
        titleVi: 'Nâng hạng thành viên',
        titleEn: 'Climb member tiers',
        descriptionVi: 'Điểm tích lũy trọn đời mở khóa thêm ưu đãi khi dùng cùng voucher đủ điều kiện.',
        descriptionEn: 'Lifetime points unlock extra savings alongside eligible vouchers.',
      },
      {
        id: 'loyalty-3',
        titleVi: 'Đổi điểm lấy voucher',
        titleEn: 'Redeem for vouchers',
        descriptionVi: 'Đổi điểm sang mã giảm giá dùng trực tiếp tại trang thanh toán.',
        descriptionEn: 'Convert points into discount vouchers at checkout.',
      },
    ],
  },
  partner: {
    key: 'partner',
    headlineVi: 'Hợp tác đối tác & ký gửi mô hình',
    headlineEn: 'Partner & consignment program',
    leadVi: 'Dành cho cửa hàng, nhà phân phối và collector muốn ký gửi hoặc mở gian hàng trên Model Universe.',
    leadEn: 'For model shops, distributors and collectors looking to consign or sell through Model Universe.',
    highlightVi: 'Đối soát minh bạch · Tiếp cận cộng đồng collector toàn quốc',
    highlightEn: 'Transparent settlement · Nationwide collector reach',
    steps: [
      {
        id: 'partner-1',
        titleVi: 'Gửi hồ sơ hợp tác',
        titleEn: 'Submit partner inquiry',
        descriptionVi: 'Liên hệ qua email hoặc Zalo kèm danh mục sản phẩm dự kiến.',
        descriptionEn: 'Reach out by email or Zalo with your catalog overview.',
      },
      {
        id: 'partner-2',
        titleVi: 'Kiểm định & lên kệ',
        titleEn: 'Verify & publish listings',
        descriptionVi: 'Chụp ảnh thực tế, mô tả tình trạng chuẩn và đăng bán trên hệ thống.',
        descriptionEn: 'Standardized photos, clear condition notes and storefront listing.',
      },
      {
        id: 'partner-3',
        titleVi: 'Đối soát định kỳ',
        titleEn: 'Scheduled settlement',
        descriptionVi: 'Theo dõi tồn kho, đơn hàng và nhận thanh toán đối soát rõ ràng.',
        descriptionEn: 'Track stock, orders and receive transparent periodic payouts.',
      },
    ],
  },
};
