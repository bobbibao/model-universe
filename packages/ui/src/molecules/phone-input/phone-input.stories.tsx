import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { isValidVnPhone, PhoneInput } from './phone-input';

const meta = {
  title: 'Molecules/PhoneInput',
  component: PhoneInput,
  tags: ['autodocs'],
  args: {
    value: '0912345678',
    shouldFormatDisplay: true,
    hasError: false,
    disabled: false,
    'aria-label': 'Phone number',
    onValueChange: () => undefined,
  },
} satisfies Meta<typeof PhoneInput>;

export default meta;
type Story = StoryObj<typeof meta>;

const InteractivePhone = ({
  initialValue,
  countryPrefix,
  shouldFormatDisplay = true,
}: {
  readonly initialValue: string;
  readonly countryPrefix?: string | undefined;
  readonly shouldFormatDisplay?: boolean | undefined;
}) => {
  const [phone, setPhone] = useState(initialValue);
  const [formatted, setFormatted] = useState(initialValue);
  const isPhoneValid = isValidVnPhone(phone);

  return (
    <div className="flex max-w-md flex-col gap-2">
      <PhoneInput
        aria-label="Recipient phone"
        value={phone}
        countryPrefix={countryPrefix}
        shouldFormatDisplay={shouldFormatDisplay}
        hasError={phone.length > 0 && !isPhoneValid}
        onValueChange={(nextNormalized, nextFormatted) => {
          setPhone(nextNormalized);
          setFormatted(nextFormatted);
        }}
      />
      <p className="text-xs text-muted dark:text-bodydark">
        Normalized: {phone || '(empty)'} | Formatted: {formatted || '(empty)'} | Valid: {isPhoneValid ? 'yes' : 'no'}
      </p>
    </div>
  );
};

export const Default: Story = {
  render: () => <InteractivePhone initialValue="0912345678" />,
};

export const WithCountryPrefix: Story = {
  render: () => <InteractivePhone initialValue="0909123456" countryPrefix="+84" />,
};

export const UnformattedDigits: Story = {
  render: () => <InteractivePhone initialValue="0912345678" shouldFormatDisplay={false} />,
};
