import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSearchText } from '../src/hooks/use-search-text';

const SearchProbe = ({ current, onSearch }: { readonly current: string; readonly onSearch: (q: string) => void }) => {
  const [text, setText] = useSearchText(current, onSearch);
  return (
    <input
      aria-label="Tìm kiếm"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
      }}
    />
  );
};

afterEach(() => {
  vi.useRealTimers();
});

describe('useSearchText', () => {
  it('follows external URL changes and allows typing the cleared word again right away', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { rerender } = render(<SearchProbe current="an" onSearch={onSearch} />);
    const input = screen.getByLabelText('Tìm kiếm');
    expect(input).toHaveValue('an');

    rerender(<SearchProbe current="" onSearch={onSearch} />);
    expect(input).toHaveValue('');

    fireEvent.change(input, { target: { value: 'an' } });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenLastCalledWith('an');

    rerender(<SearchProbe current="binh" onSearch={onSearch} />);
    expect(input).toHaveValue('binh');
  });

  it('cancels pending typing when the URL changes from outside before debounce settles', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { rerender } = render(<SearchProbe current="an" onSearch={onSearch} />);
    const input = screen.getByLabelText('Tìm kiếm');

    fireEvent.change(input, { target: { value: 'anh' } });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    rerender(<SearchProbe current="" onSearch={onSearch} />);
    expect(input).toHaveValue('');

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('keeps letters typed while earlier searches are still on their way', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { rerender } = render(<SearchProbe current="" onSearch={onSearch} />);
    const input = screen.getByLabelText('Tìm kiếm');

    fireEvent.change(input, { target: { value: 'a' } });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onSearch).toHaveBeenNthCalledWith(1, 'a');

    fireEvent.change(input, { target: { value: 'ab' } });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onSearch).toHaveBeenNthCalledWith(2, 'ab');

    fireEvent.change(input, { target: { value: 'abc' } });
    rerender(<SearchProbe current="a" onSearch={onSearch} />);
    expect(input).toHaveValue('abc');

    rerender(<SearchProbe current="ab" onSearch={onSearch} />);
    expect(input).toHaveValue('abc');

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onSearch).toHaveBeenNthCalledWith(3, 'abc');

    rerender(<SearchProbe current="abc" onSearch={onSearch} />);
    expect(input).toHaveValue('abc');

    // Once earlier searches settled, going back to one of them is an external change.
    rerender(<SearchProbe current="a" onSearch={onSearch} />);
    expect(input).toHaveValue('a');
  });
});
