import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from '../../../src/molecules/toast/toast';

const TestToastHarness = ({ onAction }: { readonly onAction: () => void }): JSX.Element => {
  const { notify, dismiss, toasts } = useToast();

  return (
    <div>
      <span data-testid="toast-count">{toasts.length}</span>
      <button
        type="button"
        onClick={() => {
          notify({
            tone: 'success',
            title: 'Added to bag',
            description: 'RX-78-2 Ver. 3.0',
            action: { label: 'View bag', altText: 'Open shopping bag', onClick: onAction },
          });
        }}
      >
        Trigger success
      </button>
      <button
        type="button"
        onClick={() => {
          notify({
            tone: 'info',
            title: `Notice ${toasts.length + 1}`,
          });
        }}
      >
        Trigger info
      </button>
      <button
        type="button"
        onClick={() => {
          dismiss();
        }}
      >
        Clear all
      </button>
    </div>
  );
};

describe('Toast', () => {
  it('enqueues toasts via useToast, invokes action button, and closes with >= 44px button', async () => {
    const user = userEvent.setup();
    const handleAction = vi.fn();

    render(
      <ToastProvider closeLabel="Close alert">
        <TestToastHarness onAction={handleAction} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Trigger success' }));

    expect(screen.getByText('Added to bag')).toBeInTheDocument();
    expect(screen.getByText('RX-78-2 Ver. 3.0')).toBeInTheDocument();

    const closeButton = screen.getByRole('button', { name: 'Close alert' });
    expect(closeButton).toHaveClass('h-11', 'w-11');

    const actionButton = screen.getByRole('button', { name: 'View bag' });
    await user.click(actionButton);
    expect(handleAction).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Trigger success' }));
    await user.click(screen.getByRole('button', { name: 'Close alert' }));
    expect(screen.getByTestId('toast-count')).toHaveTextContent('0');
  });

  it('enforces maxVisible FIFO cap and supports dismiss all', async () => {
    const user = userEvent.setup();

    render(
      <ToastProvider maxVisible={2}>
        <TestToastHarness onAction={vi.fn()} />
      </ToastProvider>,
    );

    const triggerInfo = screen.getByRole('button', { name: 'Trigger info' });
    await user.click(triggerInfo);
    await user.click(triggerInfo);
    await user.click(triggerInfo);

    expect(screen.getByTestId('toast-count')).toHaveTextContent('2');

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(screen.getByTestId('toast-count')).toHaveTextContent('0');
  });

  it('throws when useToast is called outside ToastProvider', () => {
    const OrphanConsumer = (): JSX.Element => {
      useToast();
      return <div />;
    };

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<OrphanConsumer />)).toThrow('useToast must be used within a ToastProvider');
    consoleErrorSpy.mockRestore();
  });

  it('tells a toast that was closed by hand from one that ran out of time', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const Harness = (): JSX.Element => {
      const { notify } = useToast();
      return (
        <button
          type="button"
          onClick={() => {
            notify({ title: 'Order', durationMs: 50, onClose });
          }}
        >
          Notify
        </button>
      );
    };
    render(
      <ToastProvider>
        <Harness />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Notify' }));
    await waitFor(() => {
      expect(screen.queryByText('Order')).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
