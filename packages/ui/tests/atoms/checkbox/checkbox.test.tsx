import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox } from '../../../src/atoms/checkbox/checkbox';

describe('Checkbox', () => {
  it('toggles checked state via >= 44px label wrapper and links description', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();

    render(
      <Checkbox label="Enable alerts" description="Delivered immediately" onCheckedChange={handleCheckedChange} />,
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Enable alerts' });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAccessibleDescription('Delivered immediately');
    expect(checkbox.closest('label')).toHaveClass('min-h-11');

    await user.click(screen.getByText('Enable alerts'));
    expect(handleCheckedChange).toHaveBeenCalledWith(true);
    expect(checkbox).toBeChecked();
  });

  it('supports indeterminate state and error styling', () => {
    render(<Checkbox checked="indeterminate" hasError aria-label="Select all items" />);

    const checkbox = screen.getByRole('checkbox', { name: 'Select all items' });
    expect(checkbox).toHaveAttribute('data-state', 'indeterminate');
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox).toHaveClass('border-danger', 'dark:border-danger');
    expect(checkbox).not.toHaveClass('dark:border-form-strokedark');
    expect(checkbox.querySelector('[data-slot="checkbox-indeterminate"]')).not.toBeNull();
  });

  it('does not toggle when disabled', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();

    render(<Checkbox disabled label="Disabled option" onCheckedChange={handleCheckedChange} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Disabled option' });
    expect(checkbox).toBeDisabled();

    await user.click(checkbox);
    expect(handleCheckedChange).not.toHaveBeenCalled();
  });
});
