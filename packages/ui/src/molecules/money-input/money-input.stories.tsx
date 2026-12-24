import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MoneyInput } from './money-input';

const meta = {
  title: 'Molecules/MoneyInput',
  component: MoneyInput,
  tags: ['autodocs'],
  args: {
    valueVnd: 1_880_000,
    locale: 'vi',
    minVnd: 0,
    currencySymbol: '₫',
    hasError: false,
    disabled: false,
    'aria-label': 'Amount in VND',
    onValueVndChange: () => undefined,
  },
} satisfies Meta<typeof MoneyInput>;

export default meta;
type Story = StoryObj<typeof meta>;

const InteractiveMoneyInput = ({
  initialVnd,
  locale = 'vi',
  minVnd = 0,
  maxVnd,
  quickAmountsVnd,
  hasError = false,
}: {
  readonly initialVnd: number | null;
  readonly locale?: 'vi' | 'en' | undefined;
  readonly minVnd?: number | undefined;
  readonly maxVnd?: number | undefined;
  readonly quickAmountsVnd?: readonly number[] | undefined;
  readonly hasError?: boolean | undefined;
}) => {
  const [amountVnd, setAmountVnd] = useState<number | null>(initialVnd);

  return (
    <div className="flex max-w-md flex-col gap-2">
      <MoneyInput
        aria-label="Deposit amount"
        valueVnd={amountVnd}
        onValueVndChange={setAmountVnd}
        locale={locale}
        minVnd={minVnd}
        maxVnd={maxVnd}
        quickAmountsVnd={quickAmountsVnd}
        hasError={hasError}
      />
      <p className="text-xs text-muted dark:text-bodydark">Raw VND integer: {amountVnd ?? 'null'}</p>
    </div>
  );
};

export const VietnameseDefault: Story = {
  render: () => <InteractiveMoneyInput initialVnd={1_880_000} locale="vi" />,
};

export const EnglishLocale: Story = {
  render: () => <InteractiveMoneyInput initialVnd={1_880_000} locale="en" />,
};

export const WithQuickAmounts: Story = {
  render: () => (
    <InteractiveMoneyInput
      initialVnd={500_000}
      minVnd={100_000}
      maxVnd={5_000_000}
      quickAmountsVnd={[200_000, 500_000, 1_000_000, 2_000_000]}
    />
  ),
};

export const WithError: Story = {
  render: () => <InteractiveMoneyInput initialVnd={50_000} minVnd={100_000} hasError />,
};
