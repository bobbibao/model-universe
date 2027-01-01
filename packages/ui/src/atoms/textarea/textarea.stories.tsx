import type { Meta, StoryObj } from '@storybook/react-vite';
import { Textarea } from './textarea';

const meta = {
  title: 'Atoms/Textarea',
  component: Textarea,
  tags: ['autodocs'],
  args: {
    placeholder: 'Write notes...',
    'aria-label': 'Notes',
    hasError: false,
    resize: 'vertical',
    disabled: false,
  },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithError: Story = {
  args: {
    hasError: true,
    defaultValue: 'Missing required details',
  },
};

export const NonResizable: Story = {
  args: {
    resize: 'none',
    rows: 4,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultValue: 'Locked note',
  },
};
