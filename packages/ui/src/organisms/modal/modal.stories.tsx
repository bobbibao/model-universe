import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { Button } from '../../atoms/button';
import { Modal } from './modal';

const meta = {
  title: 'Organisms/Modal',
  component: Modal,
  tags: ['autodocs'],
  args: {
    title: 'Shipping & warranty policy',
    description: 'Applies to all sealed and pre-owned kits shipped nationwide.',
    size: 'md',
    variant: 'dialog',
    children: (
      <p className="text-sm leading-relaxed text-ink-muted dark:text-bodydark">
        Every parcel is double-boxed with corner guards. Inspect your package upon delivery and report any transit
        damage within 48 hours for a prompt replacement or refund.
      </p>
    ),
  },
} satisfies Meta<typeof Modal>;

export default meta;
type Story = StoryObj<typeof meta>;

const ControlledModalDemo = ({
  size = 'md',
  variant = 'dialog',
  shouldCloseOnOverlayClick = true,
}: {
  readonly size?: 'sm' | 'md' | 'lg' | 'xl' | undefined;
  readonly variant?: 'dialog' | 'sheet' | undefined;
  readonly shouldCloseOnOverlayClick?: boolean | undefined;
}): JSX.Element => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      size={size}
      variant={variant}
      shouldCloseOnOverlayClick={shouldCloseOnOverlayClick}
      trigger={<Button variant="primary">Open modal</Button>}
      title="Order #MU-2048 details"
      description="Review delivery contact and kit condition notes."
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setIsOpen(false);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setIsOpen(false);
            }}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-muted dark:text-bodydark">
        <p>RG 1/144 Nu Gundam — Factory sealed box, corner grade A+.</p>
        <p>Carrier: Giao Hang Nhanh (District 3, Ho Chi Minh City).</p>
      </div>
    </Modal>
  );
};

export const DialogDefault: Story = {
  render: () => <ControlledModalDemo />,
};

export const ResponsiveSheet: Story = {
  render: () => <ControlledModalDemo variant="sheet" size="md" />,
};

export const LargeLockedOverlay: Story = {
  render: () => <ControlledModalDemo size="lg" shouldCloseOnOverlayClick={false} />,
};
