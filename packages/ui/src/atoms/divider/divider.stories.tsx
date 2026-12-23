import type { Meta, StoryObj } from '@storybook/react-vite';
import { Divider } from './divider';

const meta = {
  title: 'Atoms/Divider',
  component: Divider,
  tags: ['autodocs'],
  args: {
    orientation: 'horizontal',
    tone: 'subtle',
    isDecorative: true,
  },
  argTypes: {
    orientation: {
      control: 'inline-radio',
      options: ['horizontal', 'vertical'],
    },
    tone: {
      control: 'inline-radio',
      options: ['subtle', 'strong', 'ivory'],
    },
  },
} satisfies Meta<typeof Divider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithLabel: Story = {
  args: {
    label: 'Hoặc tiếp tục với',
  },
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-10 items-center gap-4 text-sm text-ink">
      <span>Gunpla</span>
      <Divider orientation="vertical" tone="strong" />
      <span>Scale Figure</span>
      <Divider orientation="vertical" tone="ivory" />
      <span>Dụng cụ</span>
    </div>
  ),
};
