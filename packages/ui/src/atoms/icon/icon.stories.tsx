import type { Meta, StoryObj } from '@storybook/react-vite';
import { ICON_NAMES, Icon } from './icon';

const meta = {
  title: 'Atoms/Icon',
  component: Icon,
  tags: ['autodocs'],
  args: {
    name: 'bag',
    size: 20,
    strokeWidth: 1.75,
  },
  argTypes: {
    name: {
      control: 'select',
      options: [...ICON_NAMES],
    },
    size: {
      control: { type: 'range', min: 12, max: 48, step: 2 },
    },
    strokeWidth: {
      control: { type: 'range', min: 1.25, max: 2.5, step: 0.25 },
    },
  },
} satisfies Meta<typeof Icon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Gallery: Story = {
  render: () => (
    <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">
      {ICON_NAMES.map((iconName) => (
        <div
          key={iconName}
          className="flex flex-col items-center justify-center gap-2 rounded-control border border-line bg-surface p-3 text-ink"
        >
          <Icon name={iconName} size={22} />
          <span className="text-[0.6875rem] text-muted">{iconName}</span>
        </div>
      ))}
    </div>
  ),
};
