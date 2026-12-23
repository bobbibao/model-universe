import type { Meta, StoryObj } from '@storybook/react-vite';
import { Money } from './money';

const meta = {
  title: 'Atoms/Money',
  component: Money,
  tags: ['autodocs'],
  args: {
    amountVnd: 1880000,
    locale: 'vi',
    tone: 'price',
    size: 'lg',
    isSplitCurrency: true,
    isCompact: false,
    isStrikethrough: false,
    showSign: false,
  },
  argTypes: {
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
    tone: {
      control: 'select',
      options: ['default', 'price', 'sale', 'brand', 'muted', 'success', 'danger'],
    },
    size: {
      control: 'inline-radio',
      options: ['xs', 'sm', 'md', 'lg', 'xl', 'hero'],
    },
  },
} satisfies Meta<typeof Money>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CardPrice: Story = {};

export const SaleWithStrikethroughList: Story = {
  render: () => (
    <div className="flex items-baseline gap-2.5">
      <Money amountVnd={1590000} tone="sale" size="xl" isSplitCurrency />
      <Money amountVnd={1880000} tone="muted" size="sm" isStrikethrough />
    </div>
  ),
};

export const CompactAndSigned: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <Money amountVnd={12500000} isCompact tone="brand" size="lg" />
      <Money amountVnd={250000} showSign tone="success" size="md" />
      <Money amountVnd={-120000} showSign tone="danger" size="md" />
    </div>
  ),
};
