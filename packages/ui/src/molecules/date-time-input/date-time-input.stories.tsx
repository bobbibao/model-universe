import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { DateTimeInput } from './date-time-input';

const meta = {
  title: 'Molecules/DateTimeInput',
  component: DateTimeInput,
  tags: ['autodocs'],
  args: {
    mode: 'date',
    locale: 'vi',
    defaultValue: '2026-12-25',
    hasError: false,
    disabled: false,
    readOnly: false,
    'aria-label': 'Delivery date',
  },
} satisfies Meta<typeof DateTimeInput>;

export default meta;
type Story = StoryObj<typeof meta>;

const InteractiveDateTime = ({
  mode,
  locale,
  initialValue,
  min,
  max,
}: {
  readonly mode: 'date' | 'datetime';
  readonly locale: 'vi' | 'en';
  readonly initialValue: string;
  readonly min?: string | undefined;
  readonly max?: string | undefined;
}) => {
  const [selectedValue, setSelectedValue] = useState(initialValue);

  return (
    <div className="flex max-w-sm flex-col gap-2">
      <DateTimeInput
        aria-label={mode === 'datetime' ? 'Appointment date and time' : 'Appointment date'}
        mode={mode}
        locale={locale}
        value={selectedValue}
        onValueChange={setSelectedValue}
        min={min}
        max={max}
      />
      <p className="text-xs text-muted dark:text-bodydark">Value: {selectedValue || '(empty)'}</p>
    </div>
  );
};

export const DateVietnamese: Story = {
  render: () => <InteractiveDateTime mode="date" locale="vi" initialValue="2026-12-25" />,
};

export const DateTimeEnglish: Story = {
  render: () => <InteractiveDateTime mode="datetime" locale="en" initialValue="2026-12-25T14:30" />,
};

export const BoundedRange: Story = {
  render: () => (
    <InteractiveDateTime mode="date" locale="en" initialValue="2026-12-15" min="2026-12-10" max="2026-12-20" />
  ),
};
