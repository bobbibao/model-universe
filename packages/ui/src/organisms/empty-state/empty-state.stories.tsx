import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { EmptyState } from './empty-state';

const meta = {
  title: 'Organisms/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
  args: {
    title: 'Your cart is empty',
    description: 'Browse our curated Gunpla and collector figures to add your first kit.',
    iconName: 'bag',
    size: 'md',
    tone: 'surface',
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    action: <Button variant="primary">Explore catalog</Button>,
    secondaryAction: <Button variant="secondary">View pre-orders</Button>,
  },
};

export const PaperTone: Story = {
  args: {
    tone: 'paper',
    iconName: 'orders',
    title: 'No orders yet',
    description: 'Once you place an order, shipment tracking and receipts will appear here.',
    action: <Button variant="navy">Start shopping</Button>,
  },
};

export const PlainCompact: Story = {
  args: {
    size: 'sm',
    tone: 'plain',
    iconName: 'search',
    title: 'No matching kits',
    description: 'Try adjusting your grade, scale, or price range filters.',
    action: (
      <Button variant="secondary" size="sm">
        Reset filters
      </Button>
    ),
  },
};

export const WithIllustration: Story = {
  args: {
    size: 'lg',
    iconName: undefined,
    illustration: (
      <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-brand-soft text-brand-deep dark:bg-meta-4 dark:text-brand-glow">
        <span className="text-2xl font-semibold">MU</span>
      </div>
    ),
    title: 'Nothing saved to your wishlist',
    description: 'Save kits you want to track for restocks and price drops.',
    action: <Button variant="primary">Browse new arrivals</Button>,
  },
};
