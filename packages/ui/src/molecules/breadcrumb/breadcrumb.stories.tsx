import type { Meta, StoryObj } from '@storybook/react-vite';
import { Breadcrumb } from './breadcrumb';

const meta = {
  title: 'Molecules/Breadcrumb',
  component: Breadcrumb,
  tags: ['autodocs'],
  args: {
    ariaLabel: 'Breadcrumb',
    items: [
      { label: 'Home', href: '/' },
      { label: 'Model Kits', href: '/cua-hang' },
      { label: 'MG 1/100 RX-78-2 Gundam Ver. 3.0' },
    ],
  },
} satisfies Meta<typeof Breadcrumb>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithSlashSeparator: Story = {
  args: {
    separator: '/',
    items: [
      { label: 'Cửa hàng', href: '/cua-hang' },
      { label: 'Gunpla Master Grade', href: '/cua-hang?grade=mg' },
      { label: 'Sazabi Ver.Ka' },
    ],
  },
};

export const WithCustomLinkRenderer: Story = {
  args: {
    items: [
      { key: 'admin', label: 'Dashboard', href: '/admin' },
      { key: 'orders', label: 'Orders', href: '/admin/orders' },
      { key: 'order-1042', label: '#MU-1042' },
    ],
    renderLink: ({ href, className, children }) => (
      <a href={href} data-router-link="true" className={className}>
        {children}
      </a>
    ),
  },
};
