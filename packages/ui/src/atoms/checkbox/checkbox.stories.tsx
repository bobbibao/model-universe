import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox } from './checkbox';

const meta = {
  title: 'Atoms/Checkbox',
  component: Checkbox,
  tags: ['autodocs'],
  args: {
    label: 'Accept terms and conditions',
    hasError: false,
    disabled: false,
  },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const CheckedWithDescription: Story = {
  args: {
    defaultChecked: true,
    label: 'Receive status updates',
    description: 'Notifications are sent when status changes.',
  },
};

export const Indeterminate: Story = {
  args: {
    checked: 'indeterminate',
    label: 'Select all visible rows',
  },
};

export const WithError: Story = {
  args: {
    hasError: true,
    label: 'Required confirmation',
  },
};

export const StandaloneIconOnly: Story = {
  args: {
    label: undefined,
    'aria-label': 'Select row 1',
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultChecked: true,
    label: 'Locked selection',
  },
};
