import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { LoadProblem } from '../src/components/feedback/load-problem';

const waitForFrames = (): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve();
            });
          });
        });
      }),
  );

it('reads out why it failed, asks again without sending the form around it, and waits while it loads', async () => {
  const onRetry = vi.fn();
  const onSubmit = vi.fn();
  const view = (isLoading: boolean) => (
    <form onSubmit={onSubmit}>
      <LoadProblem isLoading={isLoading} onRetry={onRetry}>
        Không kết nối được.
      </LoadProblem>
    </form>
  );
  const { rerender } = render(view(false));
  expect(screen.getByRole('alert')).toHaveTextContent('Không kết nối được.');
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(onRetry).toHaveBeenCalledOnce();
  expect(onSubmit).not.toHaveBeenCalled();

  rerender(view(true));
  expect(screen.getByRole('button', { name: /Thử lại/ })).toBeDisabled();
});

it('returns focus to the section heading after a retry clears the problem, and to the new button if it fails again', async () => {
  const user = userEvent.setup();
  const view = (isShown: boolean) => (
    <section>
      <h2>Đơn gần đây</h2>
      {isShown ? <LoadProblem onRetry={() => undefined}>Không tải được.</LoadProblem> : null}
    </section>
  );

  const { rerender } = render(view(true));
  const firstRetry = screen.getByRole('button', { name: 'Thử lại' });
  await user.click(firstRetry);
  rerender(view(false));

  // Even when a slow retry lets focus settle on the section heading first, a new problem moves focus to its button.
  await waitFor(() => {
    expect(screen.getByRole('heading', { name: 'Đơn gần đây' })).toHaveFocus();
  });

  rerender(view(true));
  const secondRetry = screen.getByRole('button', { name: 'Thử lại' });
  expect(secondRetry).not.toBe(firstRetry);
  expect(secondRetry).toHaveFocus();

  await user.click(secondRetry);
  rerender(view(false));
  await waitFor(() => {
    expect(screen.getByRole('heading', { name: 'Đơn gần đây' })).toHaveFocus();
  });
});

it('returns focus to the retry button when it stayed mounted, lost focus while disabled, and failed again', async () => {
  const user = userEvent.setup();
  const view = (isLoading: boolean) => (
    <section>
      <h2>Hoàn tiền</h2>
      <LoadProblem isLoading={isLoading} onRetry={() => undefined}>
        Không tải được.
      </LoadProblem>
    </section>
  );

  const { rerender } = render(view(false));
  const retry = screen.getByRole('button', { name: 'Thử lại' });
  await user.click(retry);
  rerender(view(true));
  // Real browsers drop focus to the body when a focused button becomes disabled.
  retry.blur();
  expect(document.body).toHaveFocus();

  rerender(view(false));
  expect(retry).toHaveFocus();
});

it('never moves focus when the problem clears on its own or when the person moved focus elsewhere', async () => {
  const user = userEvent.setup();
  const view = (isShown: boolean, isLoading = false) => (
    <section>
      <h2>Danh sách</h2>
      <button type="button">Bộ lọc khác</button>
      {isShown ? (
        <LoadProblem isLoading={isLoading} onRetry={() => undefined}>
          Không tải được.
        </LoadProblem>
      ) : null}
    </section>
  );

  const { rerender } = render(view(true));
  // Problem disappears by itself while focus is on the body.
  expect(document.body).toHaveFocus();
  rerender(view(false));
  await waitForFrames();
  expect(document.body).toHaveFocus();

  // Person clicks retry, then moves focus to another control before the retry settles.
  rerender(view(true));
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  rerender(view(false));
  const filterButton = screen.getByRole('button', { name: 'Bộ lọc khác' });
  filterButton.focus();
  await waitForFrames();
  expect(filterButton).toHaveFocus();

  // When the retry fails again after the person moved focus elsewhere, focus stays where they put it.
  rerender(view(true));
  await waitForFrames();
  expect(filterButton).toHaveFocus();

  // Same when LoadProblem stayed mounted while loading and the person moved focus elsewhere.
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  rerender(view(true, true));
  filterButton.focus();
  rerender(view(true, false));
  await waitForFrames();
  expect(filterButton).toHaveFocus();
});
