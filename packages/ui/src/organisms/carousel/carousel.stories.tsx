import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../atoms/badge';
import { Button } from '../../atoms/button';
import {
  AnnouncementTicker,
  BannerCarousel,
  Carousel,
  SlidingShelf,
  type IAnnouncementTickerItem,
  type IBannerSlide,
} from './carousel';

const SAMPLE_CARDS = [
  { id: '1', title: 'RG 1/144 Hi-Nu Gundam', price: '1.150.000 ₫', grade: 'RG' },
  { id: '2', title: 'MG 1/100 Barbatos', price: '1.320.000 ₫', grade: 'MG' },
  { id: '3', title: 'HG 1/144 Aerial Rebuild', price: '490.000 ₫', grade: 'HG' },
  { id: '4', title: 'PG Unleashed RX-78-2', price: '6.800.000 ₫', grade: 'PG' },
  { id: '5', title: 'MGEX Strike Freedom', price: '4.150.000 ₫', grade: 'MGEX' },
  { id: '6', title: 'RG 1/144 Sazabi', price: '1.190.000 ₫', grade: 'RG' },
] as const;

const createSampleImage = (label: string, bg: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450"><rect width="600" height="450" fill="${bg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#102a43" font-family="sans-serif" font-size="24" font-weight="600">${label}</text></svg>`,
  )}`;

const SAMPLE_BANNERS: readonly IBannerSlide[] = [
  {
    id: 'shop',
    tone: 'light',
    headingLevel: 'h1',
    kicker: 'Model Universe',
    kickerIconName: 'spark',
    title: 'Mô hình Gunpla chính hãng, ảnh chụp thực tế tại shop',
    description: 'Chọn kit theo tỉ lệ HG, RG, MG, PG. Giao nhanh toàn quốc hoặc xem trực tiếp tại showroom.',
    primaryAction: { label: 'Khám phá cửa hàng', href: '/cua-hang', iconName: 'arrow' },
    secondaryAction: { label: 'Xem ưu đãi hôm nay', href: '/uu-dai' },
    photos: [
      {
        id: 'p1',
        src: createSampleImage('MGEX Strike Freedom', '#e2f1ea'),
        alt: 'MGEX Strike Freedom',
        href: '#kit-1',
      },
      { id: 'p2', src: createSampleImage('RG Hi-Nu', '#f4ead3'), alt: 'RG Hi-Nu Gundam', href: '#kit-2' },
      { id: 'p3', src: createSampleImage('MG Barbatos', '#ede7da'), alt: 'MG Barbatos', href: '#kit-3' },
    ],
  },
  {
    id: 'flash-sale',
    tone: 'sale',
    kicker: 'Flash Sale',
    kickerIconName: 'bolt',
    title: 'Tuần lễ Gunpla cuối năm giảm đến 25%',
    description: 'Số lượng có hạn cho từng mã kit trong kho. Tự động áp dụng giá ưu đãi khi đặt hàng.',
    countdownEndsAt: new Date(Date.now() + 8 * 3_600_000 + 24 * 60_000).toISOString(),
    countdownLabel: 'Kết thúc sau',
    primaryAction: { label: 'Mua ngay', href: '/su-kien/flash-sale', iconName: 'arrow' },
    photos: [
      { id: 's1', src: createSampleImage('RG Sazabi', '#1f4466'), alt: 'RG Sazabi' },
      { id: 's2', src: createSampleImage('PG Unleashed', '#2b577e'), alt: 'PG Unleashed' },
    ],
  },
  {
    id: 'single-kit',
    tone: 'light',
    kicker: 'Hàng hiếm mới về',
    kickerIconName: 'crown',
    title: 'Metal Build Destiny Gundam Full Package',
    description: 'Một bộ duy nhất tại showroom, hộp nguyên seal kèm ảnh kiểm tra thực tế.',
    primaryAction: { label: 'Xem chi tiết', href: '/san-pham/metal-build', iconName: 'arrow' },
    photos: [{ id: 'm1', src: createSampleImage('Metal Build Destiny', '#e6dccb'), alt: 'Metal Build Destiny' }],
  },
];

const TICKER_ITEMS: readonly IAnnouncementTickerItem[] = [
  { id: 'ship', iconName: 'truck', text: 'Freeship tới 45.000 ₫ cho đơn từ 1.500.000 ₫' },
  { id: 'coin', iconName: 'coin', text: 'Tích 1 điểm mỗi 40.000 ₫, đổi điểm lấy voucher' },
  { id: 'crown', iconName: 'crown', text: 'Hạng thành viên giảm thêm tới 2% cùng một mã đủ điều kiện' },
  { id: 'package', iconName: 'package', text: 'Ảnh chụp thực tế đúng mô hình bạn nhận' },
  { id: 'user', iconName: 'user', text: 'Xem hàng tại shop · Hotline 0912 345 678' },
];

const meta = {
  title: 'Organisms/Carousel',
  component: Carousel,
  tags: ['autodocs'],
  args: {
    label: 'Sản phẩm nổi bật',
    autoplayMs: 5000,
    isLoop: true,
    shouldShowDots: true,
    shouldShowArrows: true,
    slideBasis: '33.3333%',
    gap: '16px',
    children: null,
  },
} satisfies Meta<typeof Carousel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="px-4 py-2">
      <Carousel {...args}>
        {SAMPLE_CARDS.map((card) => (
          <article
            key={card.id}
            className="flex h-44 flex-col justify-between rounded-card border border-line bg-surface p-4 shadow-mu-sm dark:border-strokedark dark:bg-boxdark"
          >
            <Badge tone="navy">{card.grade}</Badge>
            <div>
              <h3 className="text-base font-medium text-ink dark:text-white">{card.title}</h3>
              <p className="mt-1 text-sm font-semibold text-sale">{card.price}</p>
            </div>
          </article>
        ))}
      </Carousel>
    </div>
  ),
};

export const BannerShowcase: Story = {
  render: () => <BannerCarousel slides={SAMPLE_BANNERS} />,
};

export const RankedSlidingShelf: Story = {
  render: () => (
    <SlidingShelf
      title="Bán chạy tuần này"
      note="Các bộ kit được đặt nhiều nhất tại Model Universe"
      moreHref="/cua-hang?sort=best-sellers"
      isRanked
      aside={
        <Button variant="secondary" size="sm">
          Lọc theo tỉ lệ
        </Button>
      }
      itemKeys={SAMPLE_CARDS.map((card) => card.id)}
      items={SAMPLE_CARDS.map((card) => (
        <article
          key={card.id}
          className="flex h-64 flex-col justify-between rounded-card border border-line bg-surface p-4 shadow-mu-sm dark:border-strokedark dark:bg-boxdark"
        >
          <div className="h-32 rounded-control bg-fill dark:bg-navy-900" />
          <div>
            <h3 className="text-sm font-medium text-ink dark:text-white">{card.title}</h3>
            <p className="mt-1 text-sm font-semibold text-sale">{card.price}</p>
          </div>
        </article>
      ))}
    />
  ),
};

export const LoadingShelf: Story = {
  render: () => <SlidingShelf title="Hàng mới cập bến" note="Đang tải danh sách mô hình mới" isLoading />,
};

export const StorefrontTicker: Story = {
  render: () => <AnnouncementTicker items={TICKER_ITEMS} ariaLabel="Cam kết của shop" />,
};
