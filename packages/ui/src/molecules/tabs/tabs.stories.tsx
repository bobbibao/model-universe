import type { Meta, StoryObj } from '@storybook/react-vite';
import { Icon } from '../../atoms/icon';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

const meta = {
  title: 'Molecules/Tabs',
  component: Tabs,
  tags: ['autodocs'],
  args: {
    variant: 'underline',
    listLabel: 'Product sections',
    items: [
      {
        value: 'details',
        label: 'Details',
        icon: <Icon name="box" size={16} />,
        content: (
          <p className="text-sm text-ink-muted">1/100 Master Grade snap-fit plastic model kit with inner frame.</p>
        ),
      },
      {
        value: 'specs',
        label: 'Specifications',
        badge: '8',
        content: <p className="text-sm text-ink-muted">Scale 1/100 · Bandai Spirits · Release 2024.</p>,
      },
      {
        value: 'reviews',
        label: 'Reviews',
        badge: '24',
        content: <p className="text-sm text-ink-muted">Rated 4.9 / 5 by verified builders.</p>,
      },
      {
        value: 'manual',
        label: 'Manual PDF',
        isDisabled: true,
        content: <p className="text-sm text-ink-muted">Unavailable.</p>,
      },
    ],
  },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Underline: Story = {};

export const Pill: Story = {
  args: {
    variant: 'pill',
  },
};

export const Compound: Story = {
  render: () => (
    <Tabs defaultValue="orders" variant="pill">
      <TabsList aria-label="Account sections">
        <TabsTrigger value="orders" icon={<Icon name="orders" size={16} />} badge="(12)">
          Orders
        </TabsTrigger>
        <TabsTrigger value="wishlist" icon={<Icon name="heart" size={16} />} badge="(4)">
          Wishlist
        </TabsTrigger>
      </TabsList>
      <TabsContent value="orders">
        <p className="text-sm text-ink-muted">Your recent orders appear here.</p>
      </TabsContent>
      <TabsContent value="wishlist">
        <p className="text-sm text-ink-muted">Saved kits for your next build.</p>
      </TabsContent>
    </Tabs>
  ),
};
