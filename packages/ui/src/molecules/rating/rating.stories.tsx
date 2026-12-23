import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Rating } from './rating';

const meta = {
  title: 'Molecules/Rating',
  component: Rating,
  tags: ['autodocs'],
  args: {
    value: 4.8,
    label: 'Đánh giá 4,8 trên 5 sao',
    locale: 'vi',
    size: 'md',
    shouldShowValue: true,
    reviewCount: 1240,
  },
  argTypes: {
    size: {
      control: 'inline-radio',
      options: ['sm', 'md', 'lg'],
    },
    locale: {
      control: 'inline-radio',
      options: ['vi', 'en'],
    },
  },
} satisfies Meta<typeof Rating>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ReadOnlyFractional: Story = {};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <Rating value={4.5} size="sm" label="4,5 trên 5 sao" shouldShowValue reviewCount={86} />
      <Rating value={4.8} size="md" label="4,8 trên 5 sao" shouldShowValue reviewCount={1240} />
      <Rating value={3.4} size="lg" label="3.4 out of 5 stars" locale="en" shouldShowValue reviewCount={2450} />
    </div>
  ),
};

export const InteractivePicker: Story = {
  render: () => {
    const InteractiveDemo = () => {
      const [selectedRating, setSelectedRating] = useState(4);
      return (
        <div className="flex flex-col gap-2">
          <Rating
            value={selectedRating}
            size="lg"
            label="Chọn số sao đánh giá"
            shouldShowValue
            onValueChange={setSelectedRating}
            starLabel={(star) => `${star} sao`}
          />
          <p className="text-xs text-muted">Giá trị đã chọn: {selectedRating}/5</p>
        </div>
      );
    };

    return <InteractiveDemo />;
  },
};

export const DisabledInteractive: Story = {
  args: {
    value: 3,
    size: 'lg',
    label: 'Đánh giá đã khóa',
    isDisabled: true,
    onValueChange: () => undefined,
  },
};
