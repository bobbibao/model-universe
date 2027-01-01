import { isEnglish } from '@/i18n/config';

interface IGuideSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly list?: readonly string[] | undefined;
}

interface IGuideQuestion {
  readonly question: string;
  readonly answer: string;
}

interface IGuideRelatedLink {
  readonly label: string;
  readonly path: string;
}

export interface IGuide {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly answer: string;
  /** The days it came out and was last edited, such as 2026-11-14. */
  readonly published: string;
  readonly updated: string;
  readonly sections: readonly IGuideSection[];
  readonly questions: readonly IGuideQuestion[];
  readonly related: readonly IGuideRelatedLink[];
}

export const GUIDES: readonly IGuide[] = [
  {
    slug: 'gunpla-la-gi-phan-biet-hg-rg-mg-pg',
    title: 'Gunpla là gì? Phân biệt HG, RG, MG, PG, SD và EG',
    description:
      'Gunpla là mô hình nhựa lắp ráp Gundam của Bandai. Phân biệt các dòng HG, RG, MG, PG, SD, EG theo tỷ lệ, độ chi tiết và độ khó để chọn đúng kit.',
    answer:
      'Gunpla (Gundam Plastic Model) là mô hình nhựa lắp ráp của Bandai, lắp bằng cách cắt chi tiết khỏi khung nhựa rồi ráp khớp, không cần keo. Các dòng chính khác nhau ở tỷ lệ và độ chi tiết: HG 1/144 dễ lắp, RG 1/144 chi tiết cao, MG 1/100 có khung xương, PG 1/60 lớn và phức tạp nhất, SD dáng chibi, EG dành cho người mới.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Các dòng Gunpla và tỷ lệ',
        paragraphs: [
          'Tỷ lệ cho biết mô hình nhỏ hơn "bản thật" trong phim bao nhiêu lần: 1/144 cao khoảng 12–14 cm, 1/100 khoảng 18–20 cm, 1/60 khoảng 30 cm.',
        ],
        list: [
          'EG (Entry Grade), 1/144: ít chi tiết, lắp bằng tay, không cần dụng cụ. Hợp làm kit đầu tiên.',
          'HG (High Grade), 1/144: dòng phổ biến nhất, nhiều mẫu nhất, lắp trong một buổi.',
          'RG (Real Grade), 1/144: kích thước của HG nhưng chi tiết và phân màu gần với MG; chi tiết nhỏ, cần kiên nhẫn.',
          'MG (Master Grade), 1/100: có khung xương bên trong, khớp linh hoạt, nhiều chi tiết cơ khí.',
          'PG (Perfect Grade), 1/60: lớn, phức tạp và nhiều chi tiết nhất; thường dành cho người đã có kinh nghiệm.',
          'SD (Super Deformed): dáng đầu to thân nhỏ, không theo tỷ lệ, lắp nhanh.',
        ],
      },
      {
        heading: 'Chọn dòng nào theo nhu cầu',
        paragraphs: [
          'Muốn lắp nhanh và sưu tầm nhiều mẫu thì chọn HG. Muốn một mô hình trưng bày đẹp, có chiều sâu cơ khí thì chọn MG. RG hợp với người thích chi tiết nhưng không có nhiều chỗ trưng bày. PG là lựa chọn cho một dự án dài ngày.',
          'Ngoài Bandai, nhiều hãng khác cũng làm mô hình mecha lắp ráp với thiết kế riêng, ví dụ các dòng kit Trung Quốc như Motor Nuclear, CangDao hay Moshow.',
        ],
      },
    ],
    questions: [
      {
        question: 'Lắp Gunpla có cần keo và sơn không?',
        answer:
          'Không bắt buộc. Gunpla được thiết kế để ráp khớp không cần keo và nhựa đã có màu sẵn. Sơn, kẻ lằn chìm và phủ bóng là các bước làm đẹp thêm, tuỳ người chơi.',
      },
      {
        question: 'HG và RG cùng tỷ lệ 1/144 thì khác gì nhau?',
        answer:
          'Cùng kích thước, nhưng RG có nhiều chi tiết hơn, phân màu kỹ hơn và khớp phức tạp hơn. HG ít chi tiết hơn nên dễ và nhanh lắp hơn.',
      },
    ],
    related: [
      { label: 'Xem tất cả mô hình đang bán', path: '/cua-hang' },
      { label: 'Người mới nên mua mô hình nào?', path: '/huong-dan/nguoi-moi-nen-mua-mo-hinh-nao' },
    ],
  },
  {
    slug: 'nguoi-moi-nen-mua-mo-hinh-nao',
    title: 'Người mới nên mua mô hình nào? Cách chọn kit đầu tiên',
    description:
      'Cách chọn mô hình lắp ráp đầu tiên: bắt đầu từ kit ít chi tiết, đúng ngân sách, đúng mẫu mình thích, và những điều cần biết khi mua hàng 2hand.',
    answer:
      'Người mới nên bắt đầu với một kit ít chi tiết, lắp không cần keo và không quá đắt, ví dụ dòng EG hoặc HG tỷ lệ 1/144. Chọn mẫu mình thật sự thích để có động lực lắp xong, rồi mới lên các dòng nhiều chi tiết hơn như RG hay MG.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Ba tiêu chí chọn kit đầu tiên',
        paragraphs: [],
        list: [
          'Độ khó: kit càng nhiều chi tiết nhỏ càng dễ nản. Dòng ít chi tiết giúp làm quen với cách cắt, gọt và ráp.',
          'Ngân sách: tính cả dụng cụ cơ bản (kìm cắt, dao gọt). Một kit vừa túi tiền lắp xong vẫn hơn một kit đắt bỏ dở.',
          'Sở thích: chọn mẫu mình thích trong phim, game hoặc đơn giản là thấy đẹp.',
        ],
      },
      {
        heading: 'Mua mới hay mua 2hand',
        paragraphs: [
          'Hàng mới còn nguyên khung nhựa, hợp với người muốn tự lắp từ đầu. Hàng 2hand thường rẻ hơn và có cả mẫu đã ngừng sản xuất; có thể chưa ráp hoặc đã ráp sẵn.',
          'Tại Model Universe, mỗi món 2hand ghi rõ tình trạng: đã ráp hay chưa, có thiếu phụ kiện hay có lỗi gì. Hãy đọc phần tình trạng của đúng món mình chọn trước khi đặt.',
        ],
      },
      {
        heading: 'Cần tư vấn chọn mẫu',
        paragraphs: [
          'Trợ lý AI trên website có thể lọc mô hình theo ngân sách, hãng, tỷ lệ và tình trạng, rồi so sánh các mẫu đang bán. Bạn cũng có thể nhắn Zalo hoặc gọi hotline của shop.',
        ],
      },
    ],
    questions: [
      {
        question: 'Lắp một kit HG mất bao lâu?',
        answer:
          'Tuỳ mẫu và tay nghề, người mới thường lắp xong một kit HG trong khoảng 2 đến 5 giờ nếu chỉ cắt và ráp, chưa tính sơn hay kẻ lằn chìm.',
      },
      {
        question: 'Trẻ em có lắp được không?',
        answer:
          'Được với các kit ít chi tiết, nhưng dụng cụ cắt gọt sắc và chi tiết nhỏ dễ nuốt, nên cần người lớn hỗ trợ. Nhà sản xuất ghi độ tuổi khuyến nghị trên hộp.',
      },
    ],
    related: [
      { label: 'Dụng cụ lắp ráp cơ bản', path: '/huong-dan/dung-cu-lap-rap-mo-hinh-co-ban' },
      { label: 'Gunpla là gì? Phân biệt các dòng', path: '/huong-dan/gunpla-la-gi-phan-biet-hg-rg-mg-pg' },
      { label: 'Hỏi trợ lý AI chọn mô hình', path: '/assistant' },
    ],
  },
  {
    slug: 'dung-cu-lap-rap-mo-hinh-co-ban',
    title: 'Dụng cụ lắp ráp mô hình cơ bản cho người mới',
    description:
      'Những dụng cụ cần có để lắp mô hình: kìm cắt, dao gọt, giấy nhám, nhíp; và các bước làm đẹp thêm như kẻ lằn chìm, dán decal, phủ bóng.',
    answer:
      'Để lắp một mô hình nhựa chỉ cần ba thứ: kìm cắt nhựa để cắt chi tiết khỏi khung, dao gọt để xử lý vết cắt, và giấy nhám hoặc dũa để làm mịn. Nhíp, bút kẻ lằn chìm và sơn phủ là các dụng cụ thêm vào khi muốn mô hình đẹp hơn.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Bộ dụng cụ tối thiểu',
        paragraphs: [],
        list: [
          'Kìm cắt nhựa (nipper): cắt chi tiết khỏi khung. Cắt cách chi tiết một đoạn ngắn rồi mới cắt sát để tránh trắng nhựa.',
          'Dao gọt (dao trổ): gọt phần nhựa thừa còn lại ở vết cắt.',
          'Giấy nhám hoặc dũa: làm mịn vết cắt, dùng độ nhám tăng dần.',
        ],
      },
      {
        heading: 'Dụng cụ nên có thêm',
        paragraphs: [],
        list: [
          'Nhíp: dán decal và gắn chi tiết nhỏ.',
          'Bút kẻ lằn chìm (panel line): làm nổi các đường rãnh trên giáp.',
          'Sơn phủ (topcoat) mờ hoặc bóng: bảo vệ bề mặt, giữ decal và giảm độ bóng của nhựa.',
          'Thảm cắt và hộp chia ngăn: giữ bàn làm việc gọn và không lạc chi tiết.',
        ],
      },
      {
        heading: 'Thứ tự lắp cơ bản',
        paragraphs: [
          'Làm theo sách hướng dẫn trong hộp: cắt chi tiết theo số, xử lý vết cắt, ráp từng cụm (đầu, thân, tay, chân, vũ khí) rồi ghép lại. Kẻ lằn chìm và dán decal trước khi phủ topcoat.',
        ],
      },
    ],
    questions: [
      {
        question: 'Không có kìm chuyên dụng thì dùng kéo hay bấm móng tay được không?',
        answer:
          'Có thể cắt được nhưng dễ làm trắng nhựa, nứt hoặc để lại vết cắt xấu. Một chiếc kìm cắt nhựa cơ bản là dụng cụ đáng mua đầu tiên.',
      },
      {
        question: 'Có cần sơn mô hình không?',
        answer:
          'Không bắt buộc. Nhựa của kit đã có màu. Nhiều người chỉ kẻ lằn chìm và phủ một lớp topcoat mờ là mô hình đã khác hẳn.',
      },
    ],
    related: [
      { label: 'Người mới nên mua mô hình nào?', path: '/huong-dan/nguoi-moi-nen-mua-mo-hinh-nao' },
      { label: 'Liên hệ shop để được hỗ trợ lắp ráp', path: '/contact' },
    ],
  },
  {
    slug: 'kinh-nghiem-mua-mo-hinh-2hand',
    title: 'Kinh nghiệm mua mô hình 2hand: cần kiểm tra những gì',
    description:
      'Năm điểm cần kiểm tra khi mua mô hình lắp ráp 2hand: phụ kiện, khớp và nhựa, hộp và sách hướng dẫn, mức độ hoàn thiện, và mô tả tình trạng của người bán.',
    answer:
      'Khi mua mô hình 2hand, hãy kiểm tra năm điểm: phụ kiện và vũ khí có đủ không, khớp có lỏng hay gãy chốt không, nhựa có bị dán keo hay ố vàng không, còn hộp và sách hướng dẫn không, và mô hình đã ráp, sơn hay chỉnh sửa đến mức nào. Người bán đáng tin sẽ ghi rõ từng điểm này.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Năm điểm cần kiểm tra',
        paragraphs: [],
        list: [
          'Phụ kiện và vũ khí: đối chiếu với danh sách trong sách hướng dẫn hoặc ảnh hộp.',
          'Khớp và chốt: khớp lỏng làm mô hình khó tạo dáng; chốt gãy thường phải dán keo.',
          'Bề mặt nhựa: vết dán keo, vết cắt xấu, trầy xước, ố vàng do nắng.',
          'Hộp và sách hướng dẫn: quan trọng với người sưu tầm và khi muốn bán lại.',
          'Mức độ hoàn thiện: chưa ráp, đã ráp, đã kẻ lằn chìm, đã sơn hoặc đã chỉnh sửa (custom).',
        ],
      },
      {
        heading: 'Cách Model Universe mô tả hàng 2hand',
        paragraphs: [
          'Mỗi món 2hand trên website là một sản phẩm riêng với tình trạng, giá và tồn kho của riêng nó: mới, 2hand, thiếu phụ kiện hoặc có lỗi, kèm ghi chú đã ráp hay chưa. Một mẫu có thể có nhiều món ở các tình trạng khác nhau; hãy chọn đúng món có tình trạng bạn chấp nhận.',
          'Ảnh của nhà sản xuất chỉ để tham khảo mẫu, không phải ảnh chứng minh tình trạng của một món 2hand cụ thể. Nếu cần ảnh thật, hãy nhắn shop trước khi đặt.',
        ],
      },
    ],
    questions: [
      {
        question: 'Mô hình 2hand thiếu phụ kiện có nên mua không?',
        answer:
          'Nên, nếu bạn không cần phụ kiện đó và giá đã phản ánh phần thiếu. Hãy đọc kỹ danh sách phụ kiện thiếu trong phần mô tả.',
      },
      {
        question: 'Muốn bán lại mô hình cũ thì làm thế nào?',
        answer:
          'Model Universe nhận thu mua và trade mô hình, kể cả hàng đã ráp, thiếu phụ kiện hoặc không hộp; giá được định theo tình trạng thực tế. Gửi yêu cầu kèm ảnh tại trang Thu mua.',
      },
    ],
    related: [
      { label: 'Mô hình đang bán tại shop', path: '/cua-hang' },
      { label: 'Thu mua mô hình', path: '/services/sell' },
      { label: 'Trade, đổi mô hình', path: '/services/trade' },
    ],
  },
  {
    slug: 'kit-trung-quoc-motor-nuclear-cangdao-moshow',
    title: 'Kit Trung Quốc là gì? Motor Nuclear, CangDao, Moshow khác gì Gunpla',
    description:
      'Kit Trung Quốc là mô hình mecha lắp ráp thiết kế gốc của các hãng như Motor Nuclear, CangDao, Moshow. Điểm khác so với Gunpla và lưu ý khi chọn mua.',
    answer:
      'Kit Trung Quốc ở đây là mô hình mecha lắp ráp do các hãng Trung Quốc tự thiết kế, như Motor Nuclear, CangDao và Moshow, không phải hàng nhái Gunpla. Nhiều mẫu lấy cảm hứng từ nhân vật lịch sử và thần thoại, có nhiều chi tiết giáp, và một số mẫu dùng khung hợp kim. Thông số của từng mẫu khác nhau nên cần đọc mô tả sản phẩm.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Khác gì so với Gunpla',
        paragraphs: [],
        list: [
          'Thiết kế: nhân vật và cỗ máy gốc của từng hãng, nhiều mẫu theo chủ đề Tam Quốc, Tây Du Ký, tứ linh.',
          'Vật liệu: tuỳ mẫu, có thể là nhựa hoàn toàn hoặc kết hợp khung và chi tiết hợp kim.',
          'Độ khó: nhiều mẫu có số chi tiết lớn và nhiều lớp giáp, hợp với người đã lắp vài kit.',
          'Mã sản phẩm: mỗi hãng có cách đặt mã riêng (ví dụ MNP, MNQ của Motor Nuclear), tiện để tìm đúng mẫu và đúng phiên bản màu.',
        ],
      },
      {
        heading: 'Lưu ý khi chọn mua',
        paragraphs: [
          'Một mẫu thường có nhiều phiên bản màu hoặc bản đặc biệt, giá khác nhau. Hãy đối chiếu mã sản phẩm, phiên bản, tỷ lệ và tình trạng (mới hay 2hand, đã ráp hay chưa) trên trang sản phẩm.',
        ],
      },
    ],
    questions: [
      {
        question: 'Kit Trung Quốc có phải hàng nhái không?',
        answer:
          'Các hãng nêu trong bài (Motor Nuclear, CangDao, Moshow) sản xuất mô hình theo thiết kế riêng của họ, không phải bản sao của Gunpla.',
      },
      {
        question: 'Tìm một mẫu theo mã như MNP-XH03 ở đâu?',
        answer:
          'Nhập mã sản phẩm vào ô tìm kiếm của cửa hàng hoặc hỏi trợ lý AI trên website; mỗi trang sản phẩm ghi mã, hãng, tỷ lệ và tình trạng.',
      },
    ],
    related: [
      { label: 'Mô hình Motor Nuclear', path: '/cua-hang/mo-hinh-motor-nuclear' },
      { label: 'Mô hình CangDao', path: '/cua-hang/mo-hinh-cangdao' },
      { label: 'Mô hình Moshow', path: '/cua-hang/mo-hinh-moshow' },
    ],
  },
  {
    slug: 'cach-bao-quan-mo-hinh',
    title: 'Cách bảo quản mô hình: chống ẩm, bụi và ố vàng',
    description:
      'Bảo quản mô hình lắp ráp đúng cách: tránh nắng trực tiếp, chống ẩm, chống bụi, vệ sinh và tạo dáng để khớp không lỏng, nhựa không ố vàng.',
    answer:
      'Để mô hình bền đẹp, hãy đặt nơi khô ráo, tránh nắng trực tiếp và bụi: dùng tủ kính hoặc hộp trưng bày, thêm gói hút ẩm ở nơi ẩm, và lau bụi định kỳ bằng chổi lông mềm. Nắng và nhiệt làm nhựa ố vàng và giòn; ẩm làm bong decal và gỉ chi tiết kim loại.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Ba kẻ thù của mô hình',
        paragraphs: [],
        list: [
          'Nắng và nhiệt: tia UV làm nhựa trắng ngả vàng, màu bạc đi; không đặt cạnh cửa sổ có nắng chiếu trực tiếp.',
          'Độ ẩm: làm bong decal, mốc hộp và gỉ các chi tiết kim loại; dùng gói hút ẩm hoặc tủ chống ẩm.',
          'Bụi: bám vào khe giáp và khó lau; tủ kính kín giúp giảm nhiều công vệ sinh.',
        ],
      },
      {
        heading: 'Vệ sinh và tạo dáng',
        paragraphs: [
          'Lau bụi bằng chổi lông mềm hoặc bóng thổi bụi. Không dùng dung môi mạnh vì có thể làm hỏng nhựa, sơn và decal.',
          'Tạo dáng quá căng trong thời gian dài làm khớp nhanh lỏng. Với mô hình nặng, dùng đế đỡ để giảm tải cho khớp chân.',
        ],
      },
      {
        heading: 'Giữ hộp và sách hướng dẫn',
        paragraphs: [
          'Hộp, sách hướng dẫn và phụ kiện thừa nên được giữ lại. Mô hình còn đủ hộp và phụ kiện được định giá tốt hơn khi bán lại, trade hoặc cầm cố.',
        ],
      },
    ],
    questions: [
      {
        question: 'Nhựa đã ố vàng có phục hồi được không?',
        answer:
          'Khó phục hồi hoàn toàn. Cách chắc chắn nhất là phòng từ đầu: tránh nắng trực tiếp và phủ topcoat có chống UV nếu sơn phủ.',
      },
      {
        question: 'Có nên tháo mô hình ra cất hộp khi không trưng bày?',
        answer:
          'Có thể. Tháo thành cụm lớn, bọc riêng từng cụm và để gói hút ẩm trong hộp; tránh tháo các khớp chặt nhiều lần vì dễ mòn chốt.',
      },
    ],
    related: [
      { label: 'Thu mua mô hình', path: '/services/sell' },
      { label: 'Cầm cố mô hình', path: '/services/pawn' },
      { label: 'Kinh nghiệm mua mô hình 2hand', path: '/huong-dan/kinh-nghiem-mua-mo-hinh-2hand' },
    ],
  },
] as const;

export const ENGLISH_GUIDES: readonly IGuide[] = [
  {
    slug: 'gunpla-la-gi-phan-biet-hg-rg-mg-pg',
    title: 'What Is Gunpla? HG, RG, MG, PG, SD and EG Compared',
    description:
      'Gunpla are Bandai Gundam plastic model kits. Compare HG, RG, MG, PG, SD and EG grades by scale, detail and difficulty to pick the right kit.',
    answer:
      'Gunpla (Gundam Plastic Model) are Bandai snap-fit plastic kits assembled by cutting parts from runners and joining them without glue. Grades differ by scale and detail: HG 1/144 is beginner-friendly, RG 1/144 packs high detail, MG 1/100 adds an inner frame, PG 1/60 is largest and most complex, SD is chibi, and EG is built for first-timers.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Gunpla grades and scales',
        paragraphs: [
          'Scale tells you how much smaller the model is than its in-story height: 1/144 stands about 12–14 cm tall, 1/100 around 18–20 cm, and 1/60 roughly 30 cm.',
        ],
        list: [
          'EG (Entry Grade), 1/144: few parts, tool-free snap-fit assembly. Ideal for a first build.',
          'HG (High Grade), 1/144: the widest line-up and most popular grade, usually finished in one session.',
          'RG (Real Grade), 1/144: HG size with MG-level colour separation and mechanical detail; tiny parts require patience.',
          'MG (Master Grade), 1/100: full inner frame, wider articulation and richer mechanical detail.',
          'PG (Perfect Grade), 1/60: largest, most intricate kits, usually suited to experienced builders.',
          'SD (Super Deformed): stylised big-head proportions, non-scale and quick to assemble.',
        ],
      },
      {
        heading: 'Choosing the right grade for your build',
        paragraphs: [
          'Pick HG if you want fast builds and a large shelf. Pick MG for a centrepiece with strong mechanical presence. RG suits builders who love detail in compact space, while PG is a long-term project.',
          'Beyond Bandai, many third-party studios release original mecha kits, such as Chinese brands Motor Nuclear, CangDao and Moshow.',
        ],
      },
    ],
    questions: [
      {
        question: 'Do Gunpla kits need glue or paint?',
        answer:
          'No. Gunpla parts are moulded in colour and snap together without glue. Painting, panel lining and topcoating are optional finishing steps.',
      },
      {
        question: 'What is the difference between 1/144 HG and RG?',
        answer:
          'They share the same height, but RG has far more parts, finer colour separation and more complex joints. HG has fewer parts, making it faster and easier to build.',
      },
    ],
    related: [
      { label: 'Browse all models in stock', path: '/cua-hang' },
      { label: 'Which model kit should beginners buy first?', path: '/huong-dan/nguoi-moi-nen-mua-mo-hinh-nao' },
    ],
  },
  {
    slug: 'nguoi-moi-nen-mua-mo-hinh-nao',
    title: 'Which Model Kit Should Beginners Buy? Picking Your First Kit',
    description:
      'How to choose your first model kit: start with manageable part counts, fit your budget, pick a design you love, and know what to check on pre-owned kits.',
    answer:
      'Beginners should start with a low-part-count, snap-fit kit at a comfortable price, such as an EG or 1/144 HG. Choose a design you genuinely like so you stay motivated to finish, then step up to more intricate grades like RG or MG once you know the basics.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Three criteria for your first kit',
        paragraphs: [],
        list: [
          'Difficulty: tiny, dense parts can frustrate a first build. Simpler grades let you learn nipping, nub cleanup and joint assembly smoothly.',
          'Budget: leave room for basic tools (nippers and a hobby knife). An affordable kit you finish beats an expensive one left in the box.',
          'Taste: pick a mobile suit or mecha you love from anime, games or simply how it looks on the box.',
        ],
      },
      {
        heading: 'New versus pre-owned kits',
        paragraphs: [
          'New kits come sealed on runners for building from scratch. Pre-owned kits cost less and often include discontinued releases, either unbuilt or already assembled.',
          'At Model Universe, every pre-owned listing states its exact condition: built or unbuilt, missing accessories or flaws. Read the condition note on the exact unit before ordering.',
        ],
      },
      {
        heading: 'Need help choosing a kit?',
        paragraphs: [
          'Our AI assistant can filter kits in stock by budget, brand, scale and condition and compare options for you. You can also message us on Zalo or call the hotline.',
        ],
      },
    ],
    questions: [
      {
        question: 'How long does an HG kit take to build?',
        answer:
          'Depending on the kit and your pace, beginners usually finish a straight-build HG in 2 to 5 hours, excluding panel lining or painting.',
      },
      {
        question: 'Can children build model kits?',
        answer:
          'Yes with simpler grades, though sharp nippers, hobby blades and small parts mean adult supervision is needed. Check the recommended age printed on the box.',
      },
    ],
    related: [
      { label: 'Basic model-building tools for beginners', path: '/huong-dan/dung-cu-lap-rap-mo-hinh-co-ban' },
      { label: 'What is Gunpla? Comparing the grades', path: '/huong-dan/gunpla-la-gi-phan-biet-hg-rg-mg-pg' },
      { label: 'Ask the AI assistant', path: '/assistant' },
    ],
  },
  {
    slug: 'dung-cu-lap-rap-mo-hinh-co-ban',
    title: 'Basic Model-Building Tools for Beginners',
    description:
      'The essential tools for building model kits: nippers, hobby knife, sanding sticks and tweezers, plus optional finishing steps like panel lining and topcoat.',
    answer:
      'You only need three basic tools to assemble a plastic model kit: plastic nippers to remove parts from runners, a hobby knife to trim leftover nubs, and sanding sponges or files to smooth marks. Tweezers, panel-line markers and topcoat come next when you want a cleaner finish.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Minimum starter tool set',
        paragraphs: [],
        list: [
          'Plastic nippers: cut parts cleanly off the runner. Make a first cut slightly away from the part, then a flush cut to avoid stress marks.',
          'Hobby knife: shave down any remaining plastic nub cleanly.',
          'Sandpaper or sanding files: smooth out nub marks using progressively finer grits.',
        ],
      },
      {
        heading: 'Useful tools to add later',
        paragraphs: [],
        list: [
          'Tweezers: place stickers, decals and tiny parts accurately.',
          'Panel-line marker: bring out recessed armour lines.',
          'Matte or gloss topcoat: protect surfaces, seal decals and tone down bare plastic shine.',
          'Cutting mat and parts tray: keep your desk tidy so small parts do not go missing.',
        ],
      },
      {
        heading: 'Basic build order',
        paragraphs: [
          'Follow the manual in the box: nip parts by runner number, clean nubs, build each sub-assembly (head, torso, arms, legs, weapons) and put them together. Apply panel lines and decals before spraying topcoat.',
        ],
      },
    ],
    questions: [
      {
        question: 'Can I use scissors or nail clippers instead of hobby nippers?',
        answer:
          'They can cut plastic, but they often leave white stress marks, cracks or rough edges. A basic pair of hobby nippers is the single best first tool to buy.',
      },
      {
        question: 'Do I have to paint my model kit?',
        answer:
          'Not at all. Parts come moulded in colour. Many builders only add panel lining and a matte topcoat for a dramatic upgrade.',
      },
    ],
    related: [
      { label: 'Which model kit should beginners buy?', path: '/huong-dan/nguoi-moi-nen-mua-mo-hinh-nao' },
      { label: 'Contact the shop for assembly help', path: '/contact' },
    ],
  },
  {
    slug: 'kinh-nghiem-mua-mo-hinh-2hand',
    title: 'Buying Pre-owned Model Kits: Five Things to Check',
    description:
      'Five checks before buying a pre-owned model kit: accessories, joints and plastic, box and manual, level of finish, and the seller condition notes.',
    answer:
      'Before buying a pre-owned model kit, check five things: whether weapons and accessories are complete, whether joints are loose or pegs broken, whether plastic shows glue marks or yellowing, whether the box and manual are included, and how far it has been built, painted or customised. Trustworthy sellers document each point clearly.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Five things to inspect',
        paragraphs: [],
        list: [
          'Accessories and weapons: compare against the manual parts list or box photos.',
          'Joints and pegs: loose joints struggle to hold poses; snapped pegs often need cement or pinning.',
          'Plastic surfaces: look for glue smudges, rough nub cuts, scratches or UV yellowing.',
          'Box and manual: important for collectors and future resale value.',
          'Level of finish: unbuilt, snap-built, panel-lined, painted or custom-modified.',
        ],
      },
      {
        heading: 'How Model Universe lists pre-owned units',
        paragraphs: [
          'Every pre-owned unit on our site is listed individually with its own condition, price and stock: new, pre-owned, missing parts or defective, plus assembly state. One model may have several units in different conditions—choose the exact unit that matches what you want.',
          'Manufacturer renders are for model reference only, not proof of a specific pre-owned unit. Message us before ordering if you want extra photos.',
        ],
      },
    ],
    questions: [
      {
        question: 'Is a pre-owned kit with missing parts worth buying?',
        answer:
          'Yes, if you do not need the missing accessory and the price reflects it. Always read the full missing-parts list in the product description.',
      },
      {
        question: 'How do I sell my old model kits?',
        answer:
          'Model Universe buys and trades model kits—even built, incomplete or boxless ones—priced transparently by actual condition. Submit a request with photos on our Buyback page.',
      },
    ],
    related: [
      { label: 'Models currently in stock', path: '/cua-hang' },
      { label: 'Sell your model kits', path: '/services/sell' },
      { label: 'Trade model kits', path: '/services/trade' },
    ],
  },
  {
    slug: 'kit-trung-quoc-motor-nuclear-cangdao-moshow',
    title: 'What Are Chinese Model Kits? Motor Nuclear, CangDao & Moshow vs Gunpla',
    description:
      'Chinese model kits are original mecha designs from brands like Motor Nuclear, CangDao and Moshow. How they differ from Gunpla and what to check before buying.',
    answer:
      'Chinese model kits here mean original-design mecha kits from Chinese studios such as Motor Nuclear, CangDao and Moshow—not Gunpla bootlegs. Many draw on historical and mythological figures, feature dense layered armour, and sometimes include die-cast metal frames. Specifications vary by release, so always read the product details.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'How they differ from Gunpla',
        paragraphs: [],
        list: [
          'Design: original characters and mecha created by each studio, often inspired by Three Kingdoms, Journey to the West or mythical beasts.',
          'Materials: depending on the release, full plastic or plastic paired with a die-cast alloy inner frame.',
          'Complexity: many kits have high part counts and layered armour, suited to builders with a few kits under their belt.',
          'Model codes: each studio uses its own code series (such as Motor Nuclear MNP or MNQ), handy for finding the exact edition and colourway.',
        ],
      },
      {
        heading: 'Tips when choosing a kit',
        paragraphs: [
          'A single design often comes in multiple colourways or special editions at different prices. Double-check the model code, edition, scale and condition (new or pre-owned, built or unbuilt) on the product page.',
        ],
      },
    ],
    questions: [
      {
        question: 'Are Chinese model kits bootlegs?',
        answer:
          'No. Studios like Motor Nuclear, CangDao and Moshow produce their own original mecha designs rather than copies of Bandai Gunpla.',
      },
      {
        question: 'Where can I look up a kit by code such as MNP-XH03?',
        answer:
          'Type the model code into the store search bar or ask our AI assistant; every product page lists its code, manufacturer, scale and condition.',
      },
    ],
    related: [
      { label: 'Motor Nuclear kits', path: '/cua-hang/mo-hinh-motor-nuclear' },
      { label: 'CangDao kits', path: '/cua-hang/mo-hinh-cangdao' },
      { label: 'Moshow kits', path: '/cua-hang/mo-hinh-moshow' },
    ],
  },
  {
    slug: 'cach-bao-quan-mo-hinh',
    title: 'How to Care for Model Kits: Preventing Humidity, Dust and Yellowing',
    description:
      'Keep model kits looking sharp: avoid sunlight, control humidity, block dust, clean gently and pose smartly so joints stay tight and plastic stays bright.',
    answer:
      'To keep model kits in top condition, display them in a dry spot out of direct sunlight and dust: use a glass cabinet or display case, add desiccant packs in humid rooms, and dust regularly with a soft brush. Sunlight and heat yellow and embrittle plastic; humidity lifts decals and corrodes metal parts.',
    published: '2026-11-14',
    updated: '2026-11-14',
    sections: [
      {
        heading: 'Three enemies of model kits',
        paragraphs: [],
        list: [
          'Sunlight and heat: UV rays turn white plastic yellow and fade colours; never place kits by a sunny window.',
          'Humidity: loosens decals, moulds boxes and rusts alloy hardware; use silica-gel packs or a dry cabinet.',
          'Dust: settles deep into panel lines and armour seams; enclosed glass cabinets cut cleaning time drastically.',
        ],
      },
      {
        heading: 'Cleaning and posing',
        paragraphs: [
          'Remove dust with a soft makeup brush or air blower. Avoid harsh solvents that can damage bare plastic, paint or decals.',
          'Extreme poses held for months wear joints down quickly. For heavy kits, use an action base to take the weight off leg joints.',
        ],
      },
      {
        heading: 'Keep the box and manual',
        paragraphs: [
          'Store boxes, manuals and spare parts safely. Complete kits with their original box and accessories earn stronger valuations when you sell, trade or pawn.',
        ],
      },
    ],
    questions: [
      {
        question: 'Can yellowed plastic be reversed?',
        answer:
          'It is hard to reverse completely. Prevention works best: keep kits away from direct sunlight and use a UV-cut topcoat if you clear-coat your builds.',
      },
      {
        question: 'Should I disassemble kits to store them in boxes?',
        answer:
          'You can separate major sub-assemblies, wrap each part individually and drop a desiccant pack into the box. Avoid repeatedly pulling tight pegs apart so joints do not wear loose.',
      },
    ],
    related: [
      { label: 'Sell your model kits', path: '/services/sell' },
      { label: 'Pawn loans on model kits', path: '/services/pawn' },
      { label: 'Buying pre-owned model kits', path: '/huong-dan/kinh-nghiem-mua-mo-hinh-2hand' },
    ],
  },
] as const;

export const guidesFor = (locale: string): readonly IGuide[] => (isEnglish(locale) ? ENGLISH_GUIDES : GUIDES);

export const findGuide = (slug: string, locale = 'vi'): IGuide | undefined =>
  guidesFor(locale).find((guide) => guide.slug === slug);
