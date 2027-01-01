import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from './badge';

const meta = {
  title: 'Atoms/Badge',
  component: Badge,
  tags: ['autodocs'],
  args: {
    children: 'Đang xử lý',
    tone: 'brand',
    appearance: 'soft',
    size: 'sm',
    hasDot: false,
  },
  argTypes: {
    tone: {
      control: 'select',
      options: ['neutral', 'brand', 'navy', 'gold', 'success', 'warning', 'danger', 'info', 'sale'],
    },
    appearance: {
      control: 'inline-radio',
      options: ['soft', 'solid', 'outline'],
    },
    size: {
      control: 'inline-radio',
      options: ['sm', 'md'],
    },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithStatusDot: Story = {
  args: {
    tone: 'success',
    hasDot: true,
    size: 'md',
    children: 'Đã giao hàng',
  },
};

export const AllTones: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {(['soft', 'solid', 'outline'] as const).map((appearance) => (
        <div key={appearance} className="flex flex-wrap items-center gap-2">
          {(['neutral', 'brand', 'navy', 'gold', 'success', 'warning', 'danger', 'info', 'sale'] as const).map(
            (tone) => (
              <Badge key={`${appearance}-${tone}`} tone={tone} appearance={appearance} hasDot>
                {tone}
              </Badge>
            ),
          )}
        </div>
      ))}
    </div>
  ),
};
