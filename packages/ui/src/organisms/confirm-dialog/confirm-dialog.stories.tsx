import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { ConfirmDialog } from './confirm-dialog';

const meta = {
  title: 'Organisms/ConfirmDialog',
  component: ConfirmDialog,
  tags: ['autodocs'],
  args: {
    title: 'Confirm order fulfillment',
    description: 'This will mark order #MU-2048 as packed and notify the carrier.',
    confirmLabel: 'Mark as packed',
    cancelLabel: 'Keep pending',
    processingLabel: 'Updating...',
    tone: 'brand',
    onConfirm: () => new Promise<void>((resolve) => setTimeout(resolve, 600)),
  },
} satisfies Meta<typeof ConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BrandConfirmation: Story = {
  args: {
    trigger: <Button variant="primary">Confirm fulfillment</Button>,
  },
};

export const DangerConfirmation: Story = {
  args: {
    tone: 'danger',
    title: 'Cancel buyback request?',
    description: 'This action cannot be undone. Any preliminary quote attached to this request will be voided.',
    confirmLabel: 'Cancel request',
    cancelLabel: 'Back',
    processingLabel: 'Cancelling...',
    trigger: <Button variant="danger">Cancel request</Button>,
  },
};

export const WithCustomBody: Story = {
  args: {
    tone: 'brand',
    title: 'Accept revised valuation',
    description: 'Review the updated workshop assessment before confirming payout.',
    confirmLabel: 'Accept payout',
    trigger: <Button variant="navy">Review offer</Button>,
    children: (
      <div className="rounded-control border border-ivory-line bg-cream/70 p-3 text-xs text-ink dark:border-strokedark dark:bg-meta-4 dark:text-bodydark1">
        Final offer: <strong>1.250.000 ₫</strong> · Bank transfer within 24 hours.
      </div>
    ),
  },
};
