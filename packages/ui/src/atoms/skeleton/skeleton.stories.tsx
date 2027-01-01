import type { Meta, StoryObj } from '@storybook/react-vite';
import { Skeleton } from './skeleton';

const meta = {
  title: 'Atoms/Skeleton',
  component: Skeleton,
  tags: ['autodocs'],
  args: {
    shape: 'card',
    className: 'h-40 w-64',
  },
  argTypes: {
    shape: {
      control: 'inline-radio',
      options: ['rect', 'card', 'pill', 'circle', 'text'],
    },
  },
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Shapes: Story = {
  render: () => (
    <div className="flex max-w-sm flex-col gap-3">
      <div className="flex items-center gap-3">
        <Skeleton shape="circle" className="h-12 w-12" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton shape="text" className="w-3/4" />
          <Skeleton shape="text" className="w-1/2" />
        </div>
      </div>
      <Skeleton shape="card" className="h-36 w-full" />
      <Skeleton shape="pill" className="h-7 w-24" />
    </div>
  ),
};
