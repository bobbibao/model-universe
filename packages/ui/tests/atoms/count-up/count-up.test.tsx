import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountUp } from '../../../src/atoms/count-up';

const pass = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const text = (value: number) => <b>{value}</b>;
const numbers = (container: HTMLElement) => [...container.querySelectorAll('b')].map(({ textContent }) => textContent);

describe('CountUp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs to the value, which screen readers hear from the start, and then to the next one', () => {
    const { container, rerender } = render(<CountUp value={1000}>{text}</CountUp>);
    expect(numbers(container)).toEqual(['0', '1000']);
    expect(screen.getByText('0').parentElement).toHaveAttribute('aria-hidden', 'true');

    pass(200);
    const onItsWay = Number(numbers(container)[0]);
    expect(onItsWay).toBeGreaterThan(0);
    expect(onItsWay).toBeLessThan(1000);
    pass(1000);
    expect(numbers(container)).toEqual(['1000']);

    rerender(<CountUp value={-40}>{text}</CountUp>);
    expect(numbers(container)).toEqual(['1000', '-40']);
    pass(1200);
    expect(numbers(container)).toEqual(['-40']);
  });

  it('stands at the value for somebody who asked for less motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { container } = render(<CountUp value={1000}>{text}</CountUp>);
    expect(numbers(container)).toEqual(['1000']);
    vi.restoreAllMocks();
  });
});
