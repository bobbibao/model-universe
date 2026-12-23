import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../../../src/molecules/dropdown-menu/dropdown-menu';

describe('DropdownMenu', () => {
  it('supports declarative trigger and items with >= 44px touch targets and danger tone', async () => {
    const user = userEvent.setup();
    const handleProfile = vi.fn();
    const handleLogout = vi.fn();

    render(
      <DropdownMenu
        trigger={<button type="button">Open menu</button>}
        items={[
          { id: 'hdr', kind: 'label', label: 'Account' },
          { id: 'profile', label: 'Profile', shortcut: 'G P', onSelect: handleProfile },
          { id: 'disabled', label: 'Locked', isDisabled: true },
          { id: 'sep', kind: 'separator' },
          { id: 'logout', label: 'Sign out', tone: 'danger', onSelect: handleLogout },
        ]}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(screen.getByText('Account')).toBeInTheDocument();
    expect(screen.getByRole('separator')).toBeInTheDocument();

    const profileItem = screen.getByRole('menuitem', { name: /Profile/ });
    const logoutItem = screen.getByRole('menuitem', { name: 'Sign out' });
    const disabledItem = screen.getByRole('menuitem', { name: 'Locked' });

    expect(profileItem).toHaveClass('min-h-11');
    expect(logoutItem).toHaveClass('min-h-11', 'text-danger');
    expect(disabledItem).toHaveAttribute('data-disabled');

    await user.click(profileItem);
    expect(handleProfile).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(handleLogout).toHaveBeenCalledTimes(1);
  });

  it('supports compound usage with checkbox items and keyboard navigation', async () => {
    const user = userEvent.setup();
    const handleCheckedChange = vi.fn();

    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button">Options</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Filters</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked={false} onCheckedChange={handleCheckedChange}>
            Show archived
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem>Reset</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByRole('button', { name: 'Options' });
    trigger.focus();
    await user.keyboard('{Enter}');

    const checkboxItem = screen.getByRole('menuitemcheckbox', { name: 'Show archived' });
    expect(checkboxItem).toHaveClass('min-h-11');

    await user.click(checkboxItem);
    expect(handleCheckedChange).toHaveBeenCalledWith(true);
  });
});
