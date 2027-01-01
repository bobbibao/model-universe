import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Arrive } from '../../../src/atoms/arrive';

describe('Arrive', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('waits until somebody can see it, and then does not wait for the row before it', () => {
    let tell: (isIntersecting: boolean) => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        public observe = vi.fn();
        public disconnect = disconnect;
        public constructor(callback: (entries: readonly { isIntersecting: boolean }[]) => void) {
          tell = (isIntersecting) => {
            callback([{ isIntersecting }]);
          };
        }
      },
    );
    render(<Arrive order={5}>Doanh thu</Arrive>);
    const card = screen.getByText('Doanh thu');
    expect(card.style.animationDelay).toBe('325ms');
    act(() => {
      tell(false);
    });
    expect(card).toHaveAttribute('data-seen', 'false');
    expect(card.style.animationDelay).toBe('130ms');
    act(() => {
      tell(true);
    });
    expect(card).toHaveAttribute('data-seen', 'true');
    expect(disconnect).toHaveBeenCalled();
  });
});
