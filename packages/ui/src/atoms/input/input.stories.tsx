import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from './input';

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" strokeLinecap="round" />
  </svg>
);

const meta = {
  title: 'Atoms/Input',
  component: Input,
  tags: ['autodocs'],
  args: {
    placeholder: 'Enter text...',
    'aria-label': 'Sample input',
    inputSize: 'md',
    hasError: false,
    disabled: false,
  },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = {
  args: {
    inputSize: 'lg',
    placeholder: 'Large input (48px)',
  },
};

export const WithError: Story = {
  args: {
    hasError: true,
    defaultValue: 'Invalid value',
  },
};

export const WholeNumberVnd: Story = {
  args: {
    type: 'number',
    min: 0,
    step: 1000,
    placeholder: '0',
    trailingAddon: '₫',
    'aria-label': 'Amount in VND',
  },
};

export const WithAddons: Story = {
  args: {
    leadingAddon: <SearchIcon />,
    trailingAddon: <kbd className="text-xs">/</kbd>,
    placeholder: 'Filter items...',
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultValue: 'Read-only value',
  },
};
