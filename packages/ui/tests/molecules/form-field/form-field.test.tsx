import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Button } from '../../../src/atoms/button';
import { Checkbox } from '../../../src/atoms/checkbox';
import { Input } from '../../../src/atoms/input';
import { Select } from '../../../src/atoms/select';
import { MoneyInput } from '../../../src/molecules/money-input';
import { ControlledFormField, FormField, useFormFieldIds } from '../../../src/molecules/form-field/form-field';

const IdsHarness = ({
  htmlFor,
  hasHint,
  hasError,
}: {
  readonly htmlFor?: string | undefined;
  readonly hasHint?: boolean | undefined;
  readonly hasError?: boolean | undefined;
}) => {
  const ids = useFormFieldIds({ htmlFor, hasHint, hasError, extraDescribedBy: 'extra-note' });
  return <output data-testid="ids">{JSON.stringify(ids)}</output>;
};

const checkoutFormSchema = z.object({
  recipientName: z.string().trim().min(2, 'Recipient name is too short'),
  method: z.string().min(1, 'Fulfillment method is required'),
  depositVnd: z.number().int().min(100_000, 'Deposit must be at least 100,000 VND'),
  isConfirmed: z.boolean().refine((value) => value, 'Confirmation is required'),
});

type CheckoutFormValues = z.infer<typeof checkoutFormSchema>;

const ZodCheckoutForm = ({ onValidSubmit }: { readonly onValidSubmit: (values: CheckoutFormValues) => void }) => {
  const { control, handleSubmit } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: {
      recipientName: '',
      method: '',
      depositVnd: 0,
      isConfirmed: false,
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void handleSubmit(onValidSubmit)(event);
      }}
    >
      <ControlledFormField
        control={control}
        name="recipientName"
        label="Recipient name"
        hint="Full name for delivery"
        isRequired
        render={({ field, controlAttrs }) => (
          <Input
            {...controlAttrs}
            ref={field.ref}
            name={field.name}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />

      <ControlledFormField
        control={control}
        name="method"
        label="Delivery method"
        isRequired
        render={({ field, controlAttrs }) => (
          <Select
            id={controlAttrs.id}
            aria-describedby={controlAttrs['aria-describedby']}
            hasError={controlAttrs.hasError}
            name={field.name}
            value={field.value}
            onValueChange={field.onChange}
            placeholder="Select method"
            options={[
              { value: 'courier', label: 'Courier COD' },
              { value: 'meeting', label: 'Direct meeting' },
            ]}
          />
        )}
      />

      <ControlledFormField
        control={control}
        name="depositVnd"
        label="Deposit"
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
          />
        )}
      />

      <ControlledFormField
        control={control}
        name="isConfirmed"
        label="Terms"
        render={({ field, controlAttrs }) => (
          <Checkbox
            id={controlAttrs.id}
            aria-describedby={controlAttrs['aria-describedby']}
            hasError={controlAttrs.hasError}
            checked={field.value}
            onCheckedChange={(checked) => {
              field.onChange(checked === true);
            }}
            label="I agree to order terms"
          />
        )}
      />

      <Button type="submit">Submit order</Button>
    </form>
  );
};

describe('FormField & ControlledFormField', () => {
  it('wires label, required indicator, hint, error, aria-describedby, and aria-invalid', () => {
    render(
      <FormField
        label="Email address"
        htmlFor="customer-email"
        hint="We send receipts here."
        error="Enter a valid email."
        isRequired
      >
        {(attrs) => <Input {...attrs} />}
      </FormField>,
    );

    const input = screen.getByRole('textbox', { name: /Email address/ });
    expect(input).toHaveAttribute('id', 'customer-email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'customer-email-hint customer-email-error');
    expect(screen.getByText('We send receipts here.')).toHaveAttribute('id', 'customer-email-hint');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email.');
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });

  it('builds deterministic ids via useFormFieldIds', () => {
    render(<IdsHarness htmlFor="sku" hasHint hasError />);
    const parsed = JSON.parse(screen.getByTestId('ids').textContent) as {
      controlId: string;
      hintId: string;
      errorId: string;
      describedBy: string;
    };

    expect(parsed.controlId).toBe('sku');
    expect(parsed.hintId).toBe('sku-hint');
    expect(parsed.errorId).toBe('sku-error');
    expect(parsed.describedBy).toBe('extra-note sku-hint sku-error');
  });

  it('supports plain ReactNode children with explicit htmlFor', () => {
    render(
      <FormField label="Order note" htmlFor="order-note">
        <Input id="order-note" placeholder="Optional note" />
      </FormField>,
    );

    expect(screen.getByLabelText('Order note')).toHaveAttribute('id', 'order-note');
  });

  it('validates react-hook-form + zodResolver end-to-end with ControlledFormField', async () => {
    const user = userEvent.setup();
    const handleValidSubmit = vi.fn();

    render(<ZodCheckoutForm onValidSubmit={handleValidSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Submit order' }));

    expect(await screen.findByText('Recipient name is too short')).toBeInTheDocument();
    expect(screen.getByText('Fulfillment method is required')).toBeInTheDocument();
    expect(screen.getByText('Deposit must be at least 100,000 VND')).toBeInTheDocument();
    expect(screen.getByText('Confirmation is required')).toBeInTheDocument();
    expect(handleValidSubmit).not.toHaveBeenCalled();

    const nameInput = screen.getByLabelText(/Recipient name/);
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    await user.type(nameInput, 'Tran Minh');

    await user.click(screen.getByRole('combobox', { name: /Delivery method/ }));
    await user.click(screen.getByRole('option', { name: 'Courier COD' }));

    const depositInput = screen.getByLabelText(/Deposit/);
    await user.clear(depositInput);
    await user.type(depositInput, '250000');

    await user.click(screen.getByRole('checkbox', { name: 'I agree to order terms' }));

    await user.click(screen.getByRole('button', { name: 'Submit order' }));

    await waitFor(() => {
      expect(handleValidSubmit).toHaveBeenCalledTimes(1);
    });
    expect(handleValidSubmit).toHaveBeenCalledWith(
      {
        recipientName: 'Tran Minh',
        method: 'courier',
        depositVnd: 250_000,
        isConfirmed: true,
      },
      expect.anything(),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
