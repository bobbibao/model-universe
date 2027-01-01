import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { DateRangePicker, type IDateRange } from './date-range-picker';

const meta = {
  title: 'Molecules/DateRangePicker',
  component: DateRangePicker,
  tags: ['autodocs'],
  args: {
    label: 'Khoảng thời gian',
    value: { from: '2026-12-01', to: '2026-12-24' },
    onChange: () => undefined,
    presets: [
      { label: 'Tháng này', from: '2026-12-01', to: '2026-12-24' },
      { label: 'Tháng trước', from: '2026-11-01', to: '2026-11-30' },
    ],
  },
} satisfies Meta<typeof DateRangePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [value, setValue] = useState<IDateRange>(args.value);
    return <DateRangePicker {...args} value={value} onChange={setValue} />;
  },
};
