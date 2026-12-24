import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { Button } from '../../atoms/button';
import { Drawer } from './drawer';

const meta = {
  title: 'Organisms/Drawer',
  component: Drawer,
  tags: ['autodocs'],
  args: {
    title: 'Shopping cart',
    description: '2 kits reserved for 15 minutes.',
    side: 'right',
    size: 'md',
    children: <p className="text-sm text-ink-muted dark:text-bodydark">Cart items list.</p>,
  },
} satisfies Meta<typeof Drawer>;

export default meta;
type Story = StoryObj<typeof meta>;

const DrawerDemo = ({
  side = 'right',
  size = 'md',
  label,
}: {
  readonly side?: 'left' | 'right' | 'bottom' | undefined;
  readonly size?: 'sm' | 'md' | 'lg' | undefined;
  readonly label: string;
}): JSX.Element => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      side={side}
      size={size}
      trigger={<Button variant="primary">{label}</Button>}
      title="Filter catalog"
      description="Narrow kits by scale, grade, and condition."
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setIsOpen(false);
            }}
          >
            Reset
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setIsOpen(false);
            }}
          >
            Apply filters
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-ink-muted dark:text-bodydark">
        <p>Grade: RG, MG, PG, Metal Build</p>
        <p>Condition: Factory sealed, Pre-owned A+</p>
      </div>
    </Drawer>
  );
};

export const RightPanel: Story = {
  render: () => <DrawerDemo side="right" size="md" label="Open right drawer" />,
};

export const LeftNavigation: Story = {
  render: () => <DrawerDemo side="left" size="sm" label="Open left drawer" />,
};

export const BottomSheet: Story = {
  render: () => <DrawerDemo side="bottom" size="md" label="Open bottom drawer" />,
};
