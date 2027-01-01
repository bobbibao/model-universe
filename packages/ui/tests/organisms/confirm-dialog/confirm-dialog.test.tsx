import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../../src/atoms/button';
import { ConfirmDialog } from '../../../src/organisms/confirm-dialog/confirm-dialog';

describe('ConfirmDialog', () => {
  it('handles async onConfirm with loading state, disables actions while pending, and prevents double clicks', async () => {
    const user = userEvent.setup();
    let resolveConfirm: (() => void) | undefined;
    const handleConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveConfirm = resolve;
        }),
    );

    render(
      <ConfirmDialog
        trigger={<Button variant="danger">Delete item</Button>}
        title="Delete draft?"
        description="This draft will be permanently removed."
        tone="danger"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        processingLabel="Deleting..."
        onConfirm={handleConfirm}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Delete item' }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Delete draft?')).toBeInTheDocument();
    expect(screen.getByText('This draft will be permanently removed.')).toBeInTheDocument();

    const confirmButton = screen.getByRole('button', { name: 'Delete' });
    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    expect(confirmButton).toHaveClass('bg-danger', 'min-h-11');
    expect(cancelButton).toHaveClass('min-h-11');

    await user.click(confirmButton);

    expect(handleConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled();
    expect(cancelButton).toBeDisabled();

    // Pressing Escape while pending must not dismiss the dialog.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    resolveConfirm?.();
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
  });

  it('closes when cancel is clicked and supports controlled mode with children', async () => {
    const user = userEvent.setup();
    const handleOpenChange = vi.fn();
    const handleConfirm = vi.fn();

    render(
      <ConfirmDialog isOpen onOpenChange={handleOpenChange} title="Approve quote" onConfirm={handleConfirm}>
        <p>Total amount: 850.000 ₫</p>
      </ConfirmDialog>,
    );

    expect(screen.getByText('Total amount: 850.000 ₫')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(handleOpenChange).toHaveBeenCalledWith(false);
    expect(handleConfirm).not.toHaveBeenCalled();
  });
});
