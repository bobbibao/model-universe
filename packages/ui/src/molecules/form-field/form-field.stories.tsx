import { zodResolver } from '@hookform/resolvers/zod';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '../../atoms/button';
import { Checkbox } from '../../atoms/checkbox';
import { Input } from '../../atoms/input';
import { Select } from '../../atoms/select';
import { MoneyInput } from '../money-input';
import { ControlledFormField, FormField } from './form-field';

const meta = {
  title: 'Molecules/FormField',
  component: FormField,
  tags: ['autodocs'],
  args: {
    label: 'Recipient name',
    hint: 'Use your full name for delivery verification.',
    isRequired: true,
    children: null,
  },
} satisfies Meta<typeof FormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="max-w-md">
      <FormField {...args}>{(attrs) => <Input {...attrs} placeholder="Nguyen Van A" />}</FormField>
    </div>
  ),
};

export const WithError: Story = {
  args: {
    error: 'Recipient name is required.',
  },
  render: (args) => (
    <div className="max-w-md">
      <FormField {...args}>{(attrs) => <Input {...attrs} placeholder="Nguyen Van A" />}</FormField>
    </div>
  ),
};

const checkoutDemoSchema = z.object({
  recipientName: z.string().trim().min(2, 'Enter at least 2 characters'),
  carrier: z.string().min(1, 'Choose a delivery method'),
  depositVnd: z.number().int().min(100_000, 'Minimum deposit is 100,000 VND'),
  isTermsAccepted: z.boolean().refine((value) => value, 'Accept the terms to continue'),
});

type CheckoutDemoValues = z.infer<typeof checkoutDemoSchema>;

const ReactHookFormDemo = () => {
  const [submittedValues, setSubmittedValues] = useState<CheckoutDemoValues | null>(null);
  const { control, handleSubmit } = useForm<CheckoutDemoValues>({
    resolver: zodResolver(checkoutDemoSchema),
    defaultValues: {
      recipientName: '',
      carrier: '',
      depositVnd: 0,
      isTermsAccepted: false,
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void handleSubmit((values) => {
          setSubmittedValues(values);
        })(event);
      }}
      className="flex max-w-md flex-col gap-4"
    >
      <ControlledFormField
        control={control}
        name="recipientName"
        label="Recipient name"
        hint="Used on the shipping label."
        isRequired
        render={({ field, controlAttrs }) => (
          <Input
            {...controlAttrs}
            ref={field.ref}
            name={field.name}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            placeholder="Nguyen Van A"
          />
        )}
      />

      <ControlledFormField
        control={control}
        name="carrier"
        label="Fulfillment method"
        isRequired
        render={({ field, controlAttrs }) => (
          <Select
            id={controlAttrs.id}
            aria-describedby={controlAttrs['aria-describedby']}
            hasError={controlAttrs.hasError}
            name={field.name}
            value={field.value}
            onValueChange={field.onChange}
            placeholder="Choose method"
            options={[
              { value: 'courier', label: 'Courier COD' },
              { value: 'meeting', label: 'In-person handover' },
            ]}
          />
        )}
      />

      <ControlledFormField
        control={control}
        name="depositVnd"
        label="Deposit amount"
        hint="Whole VND only."
        isRequired
        render={({ field, controlAttrs }) => (
          <MoneyInput
            id={controlAttrs.id}
            aria-describedby={controlAttrs['aria-describedby']}
            hasError={controlAttrs.hasError}
            name={field.name}
            valueVnd={field.value}
            onValueVndChange={(nextVnd) => {
              field.onChange(nextVnd ?? 0);
            }}
            onBlur={field.onBlur}
            quickAmountsVnd={[200_000, 500_000, 1_000_000]}
          />
        )}
      />

      <ControlledFormField
        control={control}
        name="isTermsAccepted"
        label="Confirmation"
        render={({ field, controlAttrs }) => (
          <Checkbox
            id={controlAttrs.id}
            aria-describedby={controlAttrs['aria-describedby']}
            hasError={controlAttrs.hasError}
            checked={field.value}
            onCheckedChange={(checked) => {
              field.onChange(checked === true);
            }}
            label="I confirm these order details"
          />
        )}
      />

      <Button type="submit" variant="primary">
        Validate form
      </Button>

      {submittedValues !== null ? (
        <pre className="rounded-control bg-fill p-3 text-xs text-ink dark:bg-meta-4 dark:text-white">
          {JSON.stringify(submittedValues, null, 2)}
        </pre>
      ) : null}
    </form>
  );
};

export const WithReactHookFormAndZod: Story = {
  render: () => <ReactHookFormDemo />,
};
