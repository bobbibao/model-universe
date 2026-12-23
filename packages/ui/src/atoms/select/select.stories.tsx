import type { Meta, StoryObj } from '@storybook/react-vite';
import { Select } from './select';

const SAMPLE_OPTIONS = [
  { value: 'newest', label: 'Newest arrivals' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'archived', label: 'Archived (unavailable)', isDisabled: true },
] as const;

const SAMPLE_GROUPS = [
  {
    label: 'Standard scale',
    options: [
      { value: '1-144', label: '1/144 Scale' },
      { value: '1-100', label: '1/100 Scale' },
    ],
  },
  {
    label: 'Large scale',
    options: [
      { value: '1-60', label: '1/60 Scale' },
      { value: '1-48', label: '1/48 Scale' },
    ],
  },
] as const;

const meta = {
  title: 'Atoms/Select',
  component: Select,
  tags: ['autodocs'],
  args: {
    'aria-label': 'Sort order',
    placeholder: 'Choose an option...',
    options: SAMPLE_OPTIONS,
    hasError: false,
    disabled: false,
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Grouped: Story = {
  args: {
    'aria-label': 'Scale selection',
    placeholder: 'Select scale...',
    options: undefined,
    groups: SAMPLE_GROUPS,
  },
};

export const WithError: Story = {
  args: {
    hasError: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    defaultValue: 'newest',
  },
};
