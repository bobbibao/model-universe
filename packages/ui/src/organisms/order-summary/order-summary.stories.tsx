import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { OrderSummary, type IOrderSummaryItem } from './order-summary';

const createThumb = (label: string, color: string): string =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">` +
      `<rect width="96" height="96" fill="#eaf0f5"/>` +
      `<rect x="14" y="34" width="68" height="28" rx="8" fill="${color}"/>` +
      `<text x="48" y="53" font-family="sans-serif" font-size="11" font-weight="600" text-anchor="middle" fill="#ffffff">${label}</text>` +
      `</svg>`,
  );

const sampleItems: readonly IOrderSummaryItem[] = [
  { id: '1', name: 'Porsche 911 GT3 RS 1:18', imageUrl: createThumb('GT3', '#102a43'), quantity: 1 },
  { id: '2', name: 'Ferrari F40 Competizione 1:18', imageUrl: createThumb('F40', '#c2331b'), quantity: 2 },
  { id: '3', name: 'Nissan GT-R R34 Z-Tune 1:18', imageUrl: createThumb('R34', '#087f5b'), quantity: 1 },
  { id: '4', name: 'Lexus LFA Nurburgring 1:18', imageUrl: createThumb('LFA', '#7a5c1e'), quantity: 1 },
  { id: '5', name: 'Honda NSX-R NA2 1:18', imageUrl: createThumb('NSX', '#1f4466'), quantity: 1 },
];

const meta: Meta<typeof OrderSummary> = {
  title: 'Organisms/OrderSummary',
  component: OrderSummary,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="max-w-[420px]">
        <Story />
      </div>
    ),
  ],
  args: {
    title: 'Tóm tắt đơn hàng',
    items: sampleItems,
    itemCount: 6,
    fulfillmentMode: 'courier',
    recipient: 'Nguyễn Minh Quân · 0909 123 456',
    address: '128 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    carrierName: 'Giao Hàng Nhanh (GHN)',
    parcelCount: 2,
    shippingFeeVnd: 45000,
    goodsSubtotalVnd: 12500000,
    discountLines: [
      { id: 'voucher', label: 'Mã giảm giá MEMBER10', amountVnd: 1250000 },
      { id: 'rank', label: 'Ưu đãi hạng Vàng', amountVnd: 350000 },
      { id: 'ship', label: 'Hỗ trợ vận chuyển', amountVnd: 45000 },
    ],
    totalVnd: 10900000,
    upfrontDueVnd: 2200000,
    remainingBalanceVnd: 8700000,
    earnedPoints: 1090,
    footerNote: 'Quét mã VietQR để xác nhận tiền cọc giữ hàng. Phần còn lại thanh toán khi nhận kiện.',
    action: (
      <Button variant="primary" size="lg" isFullWidth leadingIcon={<Icon name="lock" size={16} />}>
        Xác nhận & thanh toán cọc
      </Button>
    ),
    locale: 'vi',
  },
  argTypes: {
    fulfillmentMode: {
      control: 'inline-radio',
      options: ['courier', 'pickup'],
    },
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const CourierDepositCheckout: Story = {};

export const StorePickupFullPrepay: Story = {
  args: {
    items: sampleItems.slice(0, 2),
    itemCount: 3,
    fulfillmentMode: 'pickup',
    recipient: 'Model Universe Flagship Showroom',
    address: '42 Lý Tự Trọng, Quận 1, TP. Hồ Chí Minh',
    visitNote: 'Hẹn ghé lấy: 14:00 - 18:00, Thứ 7',
    carrierName: undefined,
    parcelCount: undefined,
    shippingFeeVnd: 0,
    goodsSubtotalVnd: 6200000,
    discountLines: [{ id: 'member', label: 'Ưu đãi thành viên', amountVnd: 620000 }],
    totalVnd: 5580000,
    upfrontDueVnd: 5580000,
    remainingBalanceVnd: 0,
    earnedPoints: 558,
    footerNote: 'Đơn đã thanh toán đủ 100%. Vui lòng mang mã đơn khi nhận tại quầy.',
  },
};

export const EnglishCourierSummary: Story = {
  args: {
    locale: 'en',
    title: 'Order summary',
    carrierName: 'Express Courier',
    discountLines: [{ id: 'voucher', label: 'Promo code COLLECTOR', amountVnd: 500000 }],
    footerNote: 'Complete QR transfer to lock inventory. Remaining balance is paid upon delivery.',
    action: (
      <Button variant="primary" size="lg" isFullWidth>
        Place order
      </Button>
    ),
  },
};
