import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchBox } from '../../../src/molecules/search-box/search-box';

afterEach(() => {
  vi.useRealTimers();
});

describe('SearchBox', () => {
  it('renders type="search", shows >= 44px clear button when non-empty, and clears + refocuses input', async () => {
    const user = userEvent.setup();
    const handleValueChange = vi.fn();
    const handleClear = vi.fn();

    render(
      <SearchBox
        aria-label="Search catalog"
        clearLabel="Clear query"
        onValueChange={handleValueChange}
        onClear={handleClear}
      />,
    );

    const input = screen.getByRole('searchbox', { name: 'Search catalog' });
    expect(input).toHaveAttribute('type', 'search');
    expect(screen.queryByRole('button', { name: 'Clear query' })).not.toBeInTheDocument();

    await user.type(input, 'gundam');
    const clearButton = screen.getByRole('button', { name: 'Clear query' });
    expect(clearButton).toHaveClass('min-h-11', 'min-w-11');

    await user.click(clearButton);
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(handleClear).toHaveBeenCalledTimes(1);
    expect(handleValueChange).toHaveBeenLastCalledWith('');
  });

  it('invokes onSearchSubmit when pressing Enter', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn();

    render(<SearchBox aria-label="Search orders" defaultValue="MU-2026" onSearchSubmit={handleSubmit} />);

    const input = screen.getByRole('searchbox', { name: 'Search orders' });
    await user.click(input);
    await user.keyboard('{Enter}');

    expect(handleSubmit).toHaveBeenCalledWith('MU-2026');
  });

  it('debounces onDebouncedChange according to debounceMs', () => {
    vi.useFakeTimers();
    const handleDebouncedChange = vi.fn();

    render(<SearchBox aria-label="Search SKUs" debounceMs={200} onDebouncedChange={handleDebouncedChange} />);

    const input = screen.getByRole('searchbox', { name: 'Search SKUs' });
    fireEvent.change(input, { target: { value: 'RG' } });
    fireEvent.change(input, { target: { value: 'RG Nu' } });

    expect(handleDebouncedChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(199);
    });
    expect(handleDebouncedChange).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(handleDebouncedChange).toHaveBeenCalledTimes(1);
    expect(handleDebouncedChange).toHaveBeenCalledWith('RG Nu');
  });

  it('renders a loading indicator when isLoading is true', () => {
    const { container } = render(<SearchBox aria-label="Search" defaultValue="Bandai" isLoading />);

    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xóa tìm kiếm' })).toBeInTheDocument();
  });
});
