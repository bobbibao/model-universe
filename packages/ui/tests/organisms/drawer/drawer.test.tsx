import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/atoms/button';
import { Drawer } from '../../../src/organisms/drawer/drawer';

describe('Drawer', () => {
  it('opens from trigger, renders content and footer, and closes via 44px close button', async () => {
    const user = userEvent.setup();

    render(
      <Drawer
        trigger={<Button>Open cart</Button>}
        title="Your cart"
        description="1 kit selected"
        footer={<Button variant="primary">Checkout</Button>}
        closeLabel="Close cart"
      >
        <p>MG 1/100 Barbatos</p>
      </Drawer>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open cart' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('data-side', 'right');
    expect(dialog).toHaveClass('right-0', 'max-w-md');
    expect(screen.getByText('MG 1/100 Barbatos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Checkout' })).toBeInTheDocument();

    const closeButton = screen.getByRole('button', { name: 'Close cart' });
    expect(closeButton).toHaveClass('h-11', 'w-11');

    await user.click(closeButton);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('applies left and bottom side/size compound variant classes', () => {
    const { rerender } = render(
      <Drawer isOpen side="left" size="sm" title="Menu">
        <p>Links</p>
      </Drawer>,
    );

    expect(screen.getByRole('dialog')).toHaveClass('left-0', 'max-w-sm');

    rerender(
      <Drawer isOpen side="bottom" size="lg" title="Filters">
        <p>Controls</p>
      </Drawer>,
    );

    expect(screen.getByRole('dialog')).toHaveClass('bottom-0', 'rounded-t-panel', 'max-h-[90dvh]');
  });

  it('invokes onOpenChange(false) when Escape is pressed', async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();

    render(
      <Drawer isOpen onOpenChange={handleOpenChange} title="Order summary">
        <p>Details</p>
      </Drawer>,
    );

    await user.keyboard('{Escape}');
    expect(handleOpenChange).toHaveBeenCalledWith(false);
  });
});
