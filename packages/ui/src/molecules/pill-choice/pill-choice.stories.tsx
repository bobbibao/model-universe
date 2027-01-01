import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { PillChoice } from './pill-choice';

const LABELS = ['7 ngày', '30 ngày', '90 ngày'] as const;

const meta = {
  title: 'Molecules/PillChoice',
  component: PillChoice,
  tags: ['autodocs'],
  args: {
    label: 'Khoảng thời gian',
    options: [],
    onPick: () => undefined,
    isFramed: true,
  },
} satisfies Meta<typeof PillChoice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: ({ label, isFramed }) => {
    const [picked, setPicked] = useState<string>(LABELS[0]);
    return (
      <PillChoice
        label={label}
        isFramed={isFramed}
        options={LABELS.map((value) => ({ value, label: value, isPressed: value === picked }))}
        onPick={setPicked}
      />
    );
  },
};
