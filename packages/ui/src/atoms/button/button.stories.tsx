import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';

const ArrowIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
  </svg>
);

const meta = {
  title: 'Atoms/Button',
  component: Button,
  tags: ['autodocs'],
  args: {
    children: 'Confirm action',
    variant: 'primary',
    size: 'md',
    isFullWidth: false,
    isLoading: false,
    disabled: false,
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};

export const Secondary: Story = {
  args: {
    variant: 'secondary',
    children: 'View details',
  },
};

export const Navy: Story = {
  args: {
    variant: 'navy',
    children: 'Open workspace',
  },
};

export const Ghost: Story = {
  args: {
    variant: 'ghost',
    children: 'Cancel',
  },
};

export const Danger: Story = {
  args: {
    variant: 'danger',
    children: 'Delete item',
  },
};

export const LinkVariant: Story = {
  args: {
    variant: 'link',
    children: 'Read policy',
  },
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="sm">Small (44px)</Button>
      <Button size="md">Medium (44px)</Button>
      <Button size="lg">Large (48px)</Button>
    </div>
  ),
};

export const WithIcons: Story = {
  args: {
    leadingIcon: <PlusIcon />,
    trailingIcon: <ArrowIcon />,
    children: 'Create entry',
  },
};

export const Loading: Story = {
  args: {
    isLoading: true,
    children: 'Saving...',
  },
};

export const AsChildLink: Story = {
  render: () => (
    <Button asChild variant="secondary" trailingIcon={<ArrowIcon />}>
      <a href="#section">Navigate as anchor</a>
    </Button>
  ),
};
