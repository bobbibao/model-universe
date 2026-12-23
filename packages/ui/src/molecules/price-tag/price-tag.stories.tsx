import type { Meta, StoryObj } from '@storybook/react-vite';
import { PriceTag } from './price-tag';

const meta = {
  title: 'Molecules/PriceTag',
  component: PriceTag,
  tags: ['autodocs'],
  args: {
    priceVnd: 1880000,
    salePriceVnd: 1590000,
    locale: 'vi',
    size: 'card',
    shouldShowDiscountBadge: true,
    labels: {
      saleLabel: 'Giá ưu đãi',
      memberLabel: 'Giá thành viên',
      listLabel: 'Giá gốc',
      saveLabel: (savedFormatted) => `Tiết kiệm ${savedFormatted}`,
    },
  },
  argTypes: {
    size: {
      control: 'inline-radio',
      options: ['card', 'detail'],
    },
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
} satisfies Meta<typeof PriceTag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CardSale: Story = {};

export const RegularPrice: Story = {
  args: {
    priceVnd: 1880000,
    salePriceVnd: undefined,
    memberPriceVnd: undefined,
    labels: undefined,
  },
};

export const MemberPriceCard: Story = {
  args: {
    priceVnd: 1880000,
    salePriceVnd: undefined,
    memberPriceVnd: 1692000,
    discountPercent: 10,
    labels: {
      memberLabel: 'Giá thành viên',
      listLabel: 'Giá gốc',
      tooltipText: 'Giá thành viên áp dụng khi đăng nhập',
    },
  },
};

export const DetailSale: Story = {
  args: {
    priceVnd: 3250000,
    salePriceVnd: 2690000,
    size: 'detail',
    labels: {
      saleLabel: 'Giá ưu đãi',
      listLabel: 'Giá gốc',
      saveLabel: (savedFormatted) => `Tiết kiệm ${savedFormatted}`,
    },
  },
};

export const EnglishDetail: Story = {
  args: {
    priceVnd: 3250000,
    salePriceVnd: 2690000,
    locale: 'en',
    size: 'detail',
    labels: {
      saleLabel: 'Sale price',
      listLabel: 'List',
      saveLabel: (savedFormatted) => `Save ${savedFormatted}`,
    },
  },
};
