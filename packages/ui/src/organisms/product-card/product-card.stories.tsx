import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../../atoms/button';
import { Icon } from '../../atoms/icon';
import { ProductCard, type IProductCardData } from './product-card';

const SAMPLE_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">' +
      '<rect width="480" height="480" fill="#eaf0f5"/>' +
      '<rect x="70" y="190" width="340" height="110" rx="28" fill="#102a43"/>' +
      '<circle cx="150" cy="300" r="34" fill="#d4af65"/>' +
      '<circle cx="330" cy="300" r="34" fill="#d4af65"/>' +
      '<text x="240" y="140" font-family="sans-serif" font-size="22" font-weight="600" text-anchor="middle" fill="#102a43">1:18 DIE-CAST</text>' +
      '</svg>',
  );

const baseProduct: IProductCardData = {
  id: 'mu-gt3rs-118',
  name: 'Porsche 911 GT3 RS Weissach Package 1:18 AUTOart Composite',
  href: '/shop/product/porsche-911-gt3-rs',
  imageUrl: SAMPLE_IMAGE,
  brandName: 'AUTOart',
  priceVnd: 5850000,
  salePriceVnd: 4990000,
  discountPercent: 15,
  rating: 4.9,
  reviewCount: 42,
  soldCount: 128,
  stock: 2,
  isFreeShipping: true,
  conditionBadge: 'Mới 100%',
  conditionTone: 'brand',
  tags: ['1:18', 'Full open'],
  discountEndsAt: new Date(Date.now() + 18 * 3_600_000).toISOString(),
};

const meta: Meta<typeof ProductCard> = {
  title: 'Organisms/ProductCard',
  component: ProductCard,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="max-w-[300px]">
        <Story />
      </div>
    ),
  ],
  args: {
    product: baseProduct,
    locale: 'vi',
    variant: 'grid',
    isSaved: false,
    onAddToCart: () => undefined,
    onToggleSave: () => undefined,
  },
  argTypes: {
    variant: {
      control: 'inline-radio',
      options: ['grid', 'rail'],
    },
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

export const FlashSaleInteractive: Story = {
  render: (args) => {
    const [isSaved, setIsSaved] = useState(false);
    return (
      <ProductCard
        {...args}
        isSaved={isSaved}
        onToggleSave={() => {
          setIsSaved((prev) => !prev);
        }}
      />
    );
  },
};

export const PreownedMemberPrice: Story = {
  args: {
    product: {
      id: 'mu-r34-2hand',
      name: 'Nissan Skyline GT-R R34 Nismo Z-Tune 1:18 Ignition Model',
      href: '/shop/product/r34-z-tune',
      imageUrl: SAMPLE_IMAGE,
      brandName: 'Ignition Model',
      priceVnd: 7400000,
      memberPriceVnd: 6660000,
      rating: 4.8,
      reviewCount: 19,
      soldCount: 14,
      stock: 5,
      isFreeShipping: true,
      conditionBadge: '2hand / 98%',
      conditionTone: 'warning',
      tags: ['1:18', 'Resin', 'Fullbox'],
    },
    labels: {
      priceLabels: {
        memberLabel: 'Giá thành viên',
        listLabel: 'Giá gốc',
      },
    },
  },
};

export const OtherConditionsFromPrice: Story = {
  args: {
    product: {
      id: 'mu-ferrari-f40',
      name: 'Ferrari F40 Competizione Red 1:18 Kyosho',
      href: '/shop/product/ferrari-f40',
      imageUrl: SAMPLE_IMAGE,
      brandName: 'Kyosho',
      priceVnd: 6200000,
      fromPriceVnd: 4650000,
      stock: 3,
      conditionBadge: '2hand / 95%',
      conditionTone: 'gold',
      tags: ['1:18', 'Outlet'],
    },
    footerAction: (
      <Button variant="secondary" size="sm" isFullWidth trailingIcon={<Icon name="arrow" size={14} />}>
        Chọn tình trạng
      </Button>
    ),
  },
};

export const SoldOutWithRestockAction: Story = {
  args: {
    product: {
      id: 'mu-lfa-soldout',
      name: 'Lexus LFA Nurburgring Package 1:18 AUTOart Signature',
      href: '/shop/product/lexus-lfa',
      imageUrl: SAMPLE_IMAGE,
      brandName: 'AUTOart',
      priceVnd: 8900000,
      stock: 0,
      isSoldOut: true,
      conditionBadge: 'Mới 100%',
      conditionTone: 'navy',
      tags: ['1:18', 'Rare'],
    },
    footerAction: (
      <Button variant="secondary" size="sm" isFullWidth leadingIcon={<Icon name="bell" size={15} />}>
        Báo khi có hàng
      </Button>
    ),
  },
};

export const EnglishRailCard: Story = {
  args: {
    locale: 'en',
    variant: 'rail',
    product: {
      ...baseProduct,
      conditionBadge: 'Brand new',
    },
  },
};
