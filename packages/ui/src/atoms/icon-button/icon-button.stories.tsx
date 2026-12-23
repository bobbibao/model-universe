import type { Meta, StoryObj } from '@storybook/react-vite';
import { IconButton } from './icon-button';

const SunIcon = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4" />
    <path
      d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
      strokeLinecap="round"
    />
  </svg>
);

const meta = {
  title: 'Atoms/IconButton',
  component: IconButton,
  tags: ['autodocs'],
  args: {
    'aria-label': 'Switch color theme',
    variant: 'ghost',
    size: 'md',
    shape: 'rounded',
    isLoading: false,
    disabled: false,
    children: <SunIcon />,
  },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ghost: Story = {};

export const Secondary: Story = {
  args: {
    variant: 'secondary',
  },
};

export const PrimaryCircle: Story = {
  args: {
    variant: 'primary',
    shape: 'circle',
  },
};

export const NavyLarge: Story = {
  args: {
    variant: 'navy',
    size: 'lg',
  },
};

export const Danger: Story = {
  args: {
    variant: 'danger',
    'aria-label': 'Remove entry',
  },
};

export const Loading: Story = {
  args: {
    variant: 'secondary',
    isLoading: true,
  },
};
