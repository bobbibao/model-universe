import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type JSX } from 'react';
import { Pagination } from './pagination';

const meta = {
  title: 'Molecules/Pagination',
  component: Pagination,
  tags: ['autodocs'],
  args: {
    page: 3,
    totalPages: 12,
    onPageChange: () => undefined,
    siblingCount: 1,
    shouldShowFirstLast: false,
    isDisabled: false,
  },
} satisfies Meta<typeof Pagination>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    summary: (
      <span>
        <strong className="font-semibold text-ink dark:text-white">Page 3 of 12</strong> · Showing 25–36 of 140 kits
      </span>
    ),
  },
};

export const WithFirstLastControls: Story = {
  args: {
    page: 5,
    totalPages: 20,
    shouldShowFirstLast: true,
    summary: 'Page 5 / 20 · 240 orders',
    labels: {
      navigationLabel: 'Phân trang đơn hàng',
      previousLabel: 'Trước',
      nextLabel: 'Sau',
      firstLabel: 'Trang đầu',
      lastLabel: 'Trang cuối',
      pageLabel: (targetPage) => `Đến trang ${targetPage}`,
    },
  },
};

const InteractivePagination = (): JSX.Element => {
  const [page, setPage] = useState(1);
  const totalPages = 9;

  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      shouldShowFirstLast
      onPageChange={setPage}
      summary={`Page ${page} of ${totalPages}`}
    />
  );
};

export const Interactive: Story = {
  render: () => <InteractivePagination />,
};

export const Disabled: Story = {
  args: {
    page: 2,
    totalPages: 8,
    isDisabled: true,
    summary: 'Loading page...',
  },
};
