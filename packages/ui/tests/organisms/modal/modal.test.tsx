import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/atoms/button';
import { Modal } from '../../../src/organisms/modal/modal';

describe('Modal', () => {
  it('opens from trigger, renders title/description/body/footer, and closes via 44px close button or Escape', async () => {
    const user = userEvent.setup();

    render(
      <Modal
        trigger={<Button>Open details</Button>}
        title="Kit specifications"
        description="Official Bandai Hobby release details"
        footer={<Button variant="primary">Done</Button>}
        closeLabel="Dismiss dialog"
      >
        <p>Scale 1/144 with full inner frame.</p>
      </Modal>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open details' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Kit specifications')).toBeInTheDocument();
    expect(screen.getByText('Official Bandai Hobby release details')).toBeInTheDocument();
    expect(screen.getByText('Scale 1/144 with full inner frame.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();

    const closeButton = screen.getByRole('button', { name: 'Dismiss dialog' });
    expect(closeButton).toHaveClass('h-11', 'w-11');

    await user.click(closeButton);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open details' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('applies size and sheet variant classes in controlled mode', () => {
    const handleOpenChange = vi.fn();

    render(
      <Modal isOpen onOpenChange={handleOpenChange} size="xl" variant="sheet" title="Quick checkout">
        <p>Order summary</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('sm:max-w-4xl', 'rounded-t-panel', 'bottom-0');
  });

  it('keeps dialog open when shouldCloseOnOverlayClick is false', async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();

    render(
      <Modal isOpen onOpenChange={handleOpenChange} shouldCloseOnOverlayClick={false} title="Unsaved form">
        <p>Please finish saving.</p>
      </Modal>,
    );

    const overlay = document.querySelector('[data-slot="modal-overlay"]');
    expect(overlay).toBeInTheDocument();
    if (overlay !== null) {
      await user.click(overlay);
    }

    expect(handleOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
