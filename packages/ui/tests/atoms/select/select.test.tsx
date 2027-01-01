import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select } from '../../../src/atoms/select/select';

describe('Select', () => {
  it('renders trigger with >= 44px height, opens options, and selects a value', async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();

    render(
      <Select
        aria-label="Sort by"
        placeholder="Choose order"
        options={[
          { value: 'newest', label: 'Newest' },
          { value: 'popular', label: 'Most popular' },
        ]}
        onValueChange={handleValueChange}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Sort by' });
    expect(trigger).toHaveClass('min-h-11');
    expect(trigger).toHaveTextContent('Choose order');

    await user.click(trigger);

    const option = screen.getByRole('option', { name: 'Most popular' });
    expect(option).toHaveClass('min-h-11');

    await user.click(option);
    expect(handleValueChange).toHaveBeenCalledWith('popular');
    expect(trigger).toHaveTextContent('Most popular');
  });

  it('safely ignores empty-string option values and uses their label when placeholder is omitted', async () => {
    const user = userEvent.setup();

    render(
      <Select
        aria-label="Category"
        defaultValue=""
        options={[
          { value: '', label: 'All categories' },
          { value: 'tools', label: 'Tools' },
        ]}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Category' });
    expect(trigger).toHaveTextContent('All categories');

    await user.click(trigger);
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Tools' })).toBeInTheDocument();
  });

  it('supports grouped options and error state', async () => {
    const user = userEvent.setup();

    render(
      <Select
        aria-label="Region"
        placeholder="Select region"
        hasError
        groups={[
          {
            label: 'South',
            options: [{ value: 'hcm', label: 'Ho Chi Minh City' }],
          },
          {
            label: 'North',
            options: [{ value: 'hn', label: 'Ha Noi' }],
          },
        ]}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Region' });
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveClass('border-danger');

    await user.click(trigger);
    expect(screen.getByText('South')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Ho Chi Minh City' })).toBeInTheDocument();
  });
});
