import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  DateTimeInput,
  formatDateTimeValue,
  parseDateTimeValue,
} from '../../../src/molecules/date-time-input/date-time-input';

describe('DateTimeInput helpers', () => {
  it('parses and formats date and datetime values and rejects invalid rollovers', () => {
    const parsedDate = parseDateTimeValue('2026-12-25');
    expect(parsedDate).toBeInstanceOf(Date);
    expect(formatDateTimeValue(parsedDate!, 'date')).toBe('2026-12-25');

    const parsedDateTime = parseDateTimeValue('2026-12-25T14:35');
    expect(parsedDateTime).toBeInstanceOf(Date);
    expect(formatDateTimeValue(parsedDateTime!, 'datetime')).toBe('2026-12-25T14:35');

    expect(parseDateTimeValue('2026-02-31')).toBeUndefined();
    expect(parseDateTimeValue('2026-13-01')).toBeUndefined();
    expect(parseDateTimeValue('2026-05-01T25:00')).toBeUndefined();
    expect(parseDateTimeValue('not-a-date')).toBeUndefined();
    expect(formatDateTimeValue(new Date(Number.NaN), 'date')).toBe('');
  });
});

describe('DateTimeInput', () => {
  it('opens Radix popover via >= 44px trigger, and one click on a day gives YYYY-MM-DD and closes', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DateTimeInput
        aria-label="Order date"
        mode="date"
        locale="en"
        defaultValue="2026-12-10"
        onValueChange={handleChange}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Open calendar' });
    expect(trigger).toHaveClass('min-h-11', 'min-w-11');

    await user.click(trigger);
    expect(screen.getByRole('region', { name: 'Calendar' })).toBeInTheDocument();

    const dayFifteen = screen.getByRole('button', { name: /15 December 2026/ });
    expect(screen.getByRole('button', { name: /10 December 2026/ })).toHaveAttribute('aria-pressed', 'true');
    await user.click(dayFifteen);
    expect(handleChange).toHaveBeenCalledWith('2026-12-15');
    expect(screen.getByRole('textbox', { name: 'Order date' })).toHaveValue('15/12/2026');
    expect(screen.queryByRole('region', { name: 'Calendar' })).not.toBeInTheDocument();
  });

  it('supports datetime mode with hour and minute selects and quick time slots', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DateTimeInput
        aria-label="Appointment"
        mode="datetime"
        locale="en"
        defaultValue="2026-12-10T09:00"
        onValueChange={handleChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Open calendar' }));

    await user.selectOptions(screen.getByLabelText('Hours'), '16');
    await user.selectOptions(screen.getByLabelText('Minutes'), '45');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(handleChange).toHaveBeenCalledWith('2026-12-10T16:45');
    expect(screen.getByRole('textbox', { name: 'Appointment' })).toHaveValue('10/12/2026 16:45');
  });

  it('takes a date as people write it, and leaves alone what is none', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    render(<DateTimeInput aria-label="Ngày" onValueChange={handleChange} />);
    const field = screen.getByRole('textbox', { name: 'Ngày' });
    for (const [typed, value, shown] of [
      ['5/1/2026', '2026-01-05', '05/01/2026'],
      ['2026-12-25', '2026-12-25', '25/12/2026'],
      ['31/02/2026', '31/02/2026', '31/02/2026'],
    ] as const) {
      await user.clear(field);
      await user.type(field, typed);
      expect(field).toHaveValue(typed);
      expect(handleChange).toHaveBeenLastCalledWith(value);
      await user.tab();
      expect(field).toHaveValue(shown);
    }
  });

  it('walks over the days with the arrow keys, and finds another month by its name', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    render(<DateTimeInput aria-label="Ngày" defaultValue="2026-12-30" onValueChange={handleChange} />);
    await user.click(screen.getByRole('button', { name: 'Mở lịch' }));
    screen.getByRole('button', { name: /30 tháng 12, 2026/ }).focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /(^|\D)6 tháng 1, 2027/ })).toHaveFocus();
    });

    await user.click(screen.getByRole('button', { name: 'Chọn tháng: Tháng 1, 2027' }));
    await user.click(screen.getByRole('button', { name: 'Năm trước' }));
    await user.click(screen.getByRole('button', { name: 'Tháng 2' }));
    await user.click(screen.getByRole('button', { name: /28 tháng 2, 2026/ }));
    expect(handleChange).toHaveBeenLastCalledWith('2026-02-28');
  });

  it('closes on Escape without emitting changes', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();

    render(
      <DateTimeInput
        aria-label="Event date"
        mode="date"
        locale="en"
        defaultValue="2026-12-10"
        onValueChange={handleChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Open calendar' }));
    expect(screen.getByRole('region', { name: 'Calendar' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Calendar' })).not.toBeInTheDocument();
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('disables out-of-range days and respects custom labels and disabled/readOnly states', async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <DateTimeInput
        aria-label="Window"
        mode="datetime"
        locale="en"
        defaultValue="2026-12-15T09:00"
        min="2026-12-12T00:00"
        max="2026-12-18T23:59"
        labels={{ openCalendar: 'Pick window date', apply: 'Confirm date' }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Pick window date' }));
    expect(screen.getByRole('button', { name: /11 December 2026/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /19 December 2026/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /15 December 2026/ })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Confirm date' })).toBeInTheDocument();

    rerender(
      <DateTimeInput
        aria-label="Window"
        mode="date"
        locale="en"
        defaultValue="2026-12-15"
        readOnly
        labels={{ openCalendar: 'Pick window date' }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Pick window date' })).toBeDisabled();
  });
});
