import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { CartLine, type ICartLineItemData } from './cart-line';

const SAMPLE_THUMB =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">' +
      '<rect width="160" height="160" fill="#eaf0f5"/>' +
      '<rect x="22" y="64" width="116" height="40" rx="10" fill="#102a43"/>' +
      '<circle cx="50" cy="104" r="12" fill="#d4af65"/>' +
      '<circle cx="110" cy="104" r="12" fill="#d4af65"/>' +
      '</svg>',
  );

const baseItem: ICartLineItemData = {
  id: 'line-1',
  name: 'Porsche 911 GT3 RS Weissach 1:18 AUTOart',
  href: '/shop/product/porsche-911-gt3-rs',
  imageUrl: SAMPLE_THUMB,
  brandName: 'AUTOart',
  conditionBadge: 'Mới 100%',
  conditionTone: 'brand',
  unitPriceVnd: 4500000,
  listPriceVnd: 5000000,
  discountPercent: 10,
  lineTotalVnd: 9000000,
  quantity: 2,
  maxQuantity: 5,
};

const meta: Meta<typeof CartLine> = {
  title: 'Organisms/CartLine',
  component: CartLine,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="max-w-[760px] rounded-card border border-ivory-line bg-surface px-5 dark:border-strokedark dark:bg-boxdark">
        <Story />
      </div>
    ),
  ],
  args: {
    item: baseItem,
    locale: 'vi',
    onQuantityChange: () => undefined,
    onRemove: () => undefined,
  },
  argTypes: {
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const InteractiveLine: Story = {
  render: (args) => {
    const [quantity, setQuantity] = useState(args.item.quantity);
    return (
      <CartLine
        {...args}
        item={{
          ...args.item,
          quantity,
          lineTotalVnd: args.item.unitPriceVnd * quantity,
        }}
        onQuantityChange={setQuantity}
      />
    );
  },
};

export const MemberHintPreowned: Story = {
  args: {
    item: {
      id: 'line-2',
      name: 'Nissan GT-R R34 Nismo Z-Tune 1:18 Ignition Model',
      href: '/shop/product/r34-z-tune',
      imageUrl: SAMPLE_THUMB,
      brandName: 'Ignition Model',
      conditionBadge: '2hand / 98% · Fullbox',
      conditionTone: 'warning',
      unitPriceVnd: 7400000,
      memberPriceVnd: 6660000,
      lineTotalVnd: 7400000,
      quantity: 1,
      maxQuantity: 1,
    },
  },
};

export const InsufficientStockWarning: Story = {
  args: {
    item: {
      ...baseItem,
      quantity: 4,
      maxQuantity: 2,
      lineTotalVnd: 18000000,
      statusMessage: 'Chỉ còn 2 sản phẩm trong kho.',
      statusTone: 'warning',
      isExcluded: true,
    },
    reduceToStockLabel: 'Giảm xuống 2',
    onReduceToAvailableStock: () => undefined,
  },
};

export const UnavailableExcluded: Story = {
  args: {
    item: {
      ...baseItem,
      statusMessage: 'Sản phẩm tạm hết hàng và không được tính vào đơn.',
      statusTone: 'danger',
      isUnavailable: true,
      isExcluded: true,
      partnerNote: 'Sản phẩm ký gửi đối tác',
    },
  },
};
