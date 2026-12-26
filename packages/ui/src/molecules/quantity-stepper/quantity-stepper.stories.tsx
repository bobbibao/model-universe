import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { QuantityStepper } from './quantity-stepper';

const meta = {
  title: 'Molecules/QuantityStepper',
  component: QuantityStepper,
  tags: ['autodocs'],
  args: {
    value: 1,
    min: 1,
    max: 10,
    step: 1,
    isDisabled: false,
    decreaseLabel: 'Decrease quantity',
    increaseLabel: 'Increase quantity',
    quantityLabel: 'Item quantity',
    onValueChange: () => undefined,
  },
} satisfies Meta<typeof QuantityStepper>;

export default meta;
type Story = StoryObj<typeof meta>;

const InteractiveStepper = ({
  initialValue,
  min,
  max,
  step,
  isDisabled,
}: {
  readonly initialValue: number;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly isDisabled?: boolean | undefined;
}) => {
  const [quantity, setQuantity] = useState(initialValue);
  return (
    <QuantityStepper
      value={quantity}
      onValueChange={setQuantity}
      min={min}
      max={max}
      step={step}
      isDisabled={isDisabled}
      decreaseLabel="Decrease quantity"
      increaseLabel="Increase quantity"
      quantityLabel="Item quantity"
    />
  );
};

export const Default: Story = {
  render: () => <InteractiveStepper initialValue={2} min={1} max={10} />,
};

export const AtMinimum: Story = {
  render: () => <InteractiveStepper initialValue={1} min={1} max={5} />,
};

export const AtMaximum: Story = {
  render: () => <InteractiveStepper initialValue={5} min={1} max={5} />,
};

export const StepByFive: Story = {
  render: () => <InteractiveStepper initialValue={5} min={5} max={50} step={5} />,
};

export const Disabled: Story = {
  render: () => <InteractiveStepper initialValue={3} min={1} max={10} isDisabled />,
};
