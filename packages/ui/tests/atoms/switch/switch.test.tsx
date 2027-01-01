import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from '../../../src/atoms/switch/switch';

describe('Switch', () => {
  it('toggles via >= 44px label wrapper and wires description', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();

    render(
      <Switch
        label="Instant notifications"
        description="Push updates in real time"
        onCheckedChange={handleCheckedChange}
      />,
    );

    const switchEl = screen.getByRole('switch', {
      name: 'Instant notifications',
    });
    expect(switchEl).not.toBeChecked();
    expect(switchEl).toHaveAccessibleDescription('Push updates in real time');
    expect(switchEl.closest('label')).toHaveClass('min-h-11');

    await user.click(screen.getByText('Instant notifications'));
    expect(handleCheckedChange).toHaveBeenCalledWith(true);
    expect(switchEl).toBeChecked();
  });

  it('supports standalone aria-label and sm size variant with >= 44x44px hit wrapper', () => {
    render(<Switch aria-label="Dark theme" size="sm" defaultChecked />);

    const switchEl = screen.getByRole('switch', { name: 'Dark theme' });
    expect(switchEl).toBeChecked();
    expect(switchEl).toHaveClass('h-5', 'w-9');
    expect(switchEl.parentElement).toHaveClass('min-h-11', 'min-w-11');
  });

  it('prevents toggling when disabled', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();

    render(<Switch disabled aria-label="Locked toggle" onCheckedChange={handleCheckedChange} />);

    const switchEl = screen.getByRole('switch', { name: 'Locked toggle' });
    expect(switchEl).toBeDisabled();

    await user.click(switchEl);
    expect(handleCheckedChange).not.toHaveBeenCalled();
  });
});
