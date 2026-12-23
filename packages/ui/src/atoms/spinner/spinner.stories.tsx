import type { Meta, StoryObj } from '@storybook/react-vite';
import { Spinner } from './spinner';

const meta = {
  title: 'Atoms/Spinner',
  component: Spinner,
  tags: ['autodocs'],
  args: {
    size: 'md',
    tone: 'brand',
    label: 'Đang tải dữ liệu',
    isDecorative: false,
  },
  argTypes: {
    size: {
      control: 'inline-radio',
      options: ['sm', 'md', 'lg'],
    },
    tone: {
      control: 'inline-radio',
      options: ['brand', 'current', 'white', 'muted'],
    },
  },
} satisfies Meta<typeof Spinner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner size="sm" label="Nhỏ" />
      <Spinner size="md" label="Vừa" />
      <Spinner size="lg" label="Lớn" />
    </div>
  ),
};
