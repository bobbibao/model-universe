import type { Meta, StoryObj } from '@storybook/react-vite';
import { type JSX } from 'react';
import { Button } from '../../atoms/button';
import { ToastProvider, useToast } from './toast';

const ToastTriggers = (): JSX.Element => {
  const { notify, dismiss } = useToast();

  return (
    <div className="flex flex-wrap items-center gap-3 p-4">
      <Button
        variant="primary"
        onClick={() => {
          notify({
            tone: 'success',
            title: 'Added to bag',
            description: 'MG 1/100 Sazabi Ver.Ka',
            action: {
              label: 'View bag',
              altText: 'Open shopping bag',
              onClick: () => undefined,
            },
          });
        }}
      >
        Success with action
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          notify({
            tone: 'info',
            title: 'Order synced',
            description: 'Tracking number updated from carrier.',
          });
        }}
      >
        Info toast
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          notify({
            tone: 'warning',
            title: 'Low stock',
            description: 'Only 2 units remain in Ho Chi Minh City warehouse.',
          });
        }}
      >
        Warning toast
      </Button>
      <Button
        variant="danger"
        onClick={() => {
          notify({
            tone: 'danger',
            title: 'Payment failed',
            description: 'Please verify your transfer code and try again.',
          });
        }}
      >
        Danger toast
      </Button>
      <Button
        variant="ghost"
        onClick={() => {
          dismiss();
        }}
      >
        Dismiss all
      </Button>
    </div>
  );
};

const meta = {
  title: 'Molecules/Toast',
  component: ToastProvider,
  tags: ['autodocs'],
} satisfies Meta<typeof ToastProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InteractiveQueue: Story = {
  args: {
    children: null,
  },
  render: () => (
    <ToastProvider maxVisible={3} defaultDurationMs={5000}>
      <ToastTriggers />
    </ToastProvider>
  ),
};
