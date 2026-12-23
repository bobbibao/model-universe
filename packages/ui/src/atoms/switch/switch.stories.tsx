import type { Meta, StoryObj } from '@storybook/react-vite';
import { Switch } from './switch';

const meta = {
  title: 'Atoms/Switch',
  component: Switch,
  tags: ['autodocs'],
  args: {
    label: 'Auto-refresh live feed',
    size: 'md',
    disabled: false,
  },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const CheckedWithDescription: Story = {
  args: {
    defaultChecked: true,
    label: 'Compact table rows',
    description: 'Reduces vertical cell padding for dense views.',
  },
};

export const Small: Story = {
  args: {
    size: 'sm',
    label: 'Small switch (still 44px touch height)',
  },
};

export const Standalone: Story = {
  args: {
    label: undefined,
    'aria-label': 'Toggle dark mode',
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultChecked: true,
    label: 'Locked setting',
  },
};
