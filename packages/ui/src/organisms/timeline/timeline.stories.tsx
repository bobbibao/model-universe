import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge } from '../../atoms/badge';
import { Timeline, type ITimelineItem } from './timeline';

const SERVICE_LOG_ITEMS: readonly ITimelineItem[] = [
  {
    id: 'submitted',
    title: 'Buyback request submitted',
    description: 'RG 1/144 Hi-Nu Gundam (unbuilt, sealed runners).',
    timestamp: '10 Dec 2026 · 09:15',
    status: 'completed',
    iconName: 'orders',
  },
  {
    id: 'quoted',
    title: 'Preliminary quote sent',
    description: 'Estimated value confirmed after photo review.',
    timestamp: '10 Dec 2026 · 14:20',
    status: 'completed',
    meta: <Badge tone="brand">1.150.000 ₫</Badge>,
  },
  {
    id: 'inspecting',
    title: 'Workshop inspection in progress',
    description: 'Technician is checking box seal and runner count.',
    timestamp: '12 Dec 2026 · 11:05',
    status: 'current',
    iconName: 'shield',
  },
  {
    id: 'payout',
    title: 'Payout scheduled',
    description: 'Bank transfer after final quote acceptance.',
    status: 'upcoming',
  },
];

const CHECKOUT_STEPS: readonly ITimelineItem[] = [
  { id: 'cart', title: 'Cart', description: 'Review items', status: 'completed' },
  { id: 'shipping', title: 'Shipping', description: 'Address & carrier', status: 'completed' },
  { id: 'payment', title: 'Payment', description: 'VietQR or COD', status: 'current' },
  { id: 'confirm', title: 'Confirmed', description: 'Receipt & tracking', status: 'upcoming' },
];

const meta = {
  title: 'Organisms/Timeline',
  component: Timeline,
  tags: ['autodocs'],
  args: {
    items: SERVICE_LOG_ITEMS,
    orientation: 'vertical',
  },
} satisfies Meta<typeof Timeline>;

export default meta;
type Story = StoryObj<typeof meta>;

export const VerticalLog: Story = {};

export const HorizontalStepper: Story = {
  args: {
    orientation: 'horizontal',
    items: CHECKOUT_STEPS,
  },
};

export const WarningAndDangerStates: Story = {
  args: {
    orientation: 'vertical',
    items: [
      {
        id: 'received',
        title: 'Parcel received at workshop',
        timestamp: '11 Dec 2026 · 08:40',
        status: 'completed',
      },
      {
        id: 'evidence',
        title: 'Additional photos requested',
        description: 'Missing decal sheet photo for final valuation.',
        timestamp: '11 Dec 2026 · 16:00',
        status: 'warning',
      },
      {
        id: 'cancelled',
        title: 'Return shipment initiated',
        description: 'Customer declined revised quote.',
        timestamp: '12 Dec 2026 · 10:30',
        status: 'danger',
        meta: <Badge tone="danger">Returning</Badge>,
      },
    ],
  },
};
