import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../../atoms/button';
import { Popover } from './popover';

const meta = {
  title: 'Molecules/Popover',
  component: Popover,
  tags: ['autodocs'],
  args: {
    label: 'Thông báo',
    trigger: <Button variant="mist">Mở</Button>,
    isOpen: false,
    onOpenChange: () => undefined,
    children: <p className="p-5 text-sm">Nội dung trong khung.</p>,
  },
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [isOpen, setIsOpen] = useState(false);
    return <Popover {...args} isOpen={isOpen} onOpenChange={setIsOpen} />;
  },
};
