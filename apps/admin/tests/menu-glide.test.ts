import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMenuGlide } from '../src/features/shell/hooks/use-menu-glide';

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it('measures the page once and lets the menu and the page glide to their places', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const width = { now: 248 };
  const moved = ['sidebar', 'body'].map((slot) => {
    const element = document.createElement('div');
    element.dataset.slot = `admin-${slot}`;
    element.getBoundingClientRect = () => new DOMRect(0, 0, width.now, 900);
    const animate = vi.fn(() => ({ playState: 'finished', cancel: vi.fn() }));
    Object.assign(element, { animate });
    document.body.append(element);
    return animate;
  });
  const { rerender } = renderHook(
    ({ isNarrow }) => {
      useMenuGlide(isNarrow);
    },
    { initialProps: { isNarrow: false } },
  );
  for (const animate of moved) expect(animate).not.toHaveBeenCalled();

  width.now = 72;
  rerender({ isNarrow: true });
  // The margin makes up for the width, so the page beside it keeps the width it has in the end.
  expect(moved[0]).toHaveBeenCalledWith(
    [
      { width: '248px', marginRight: '-176px' },
      { width: '72px', marginRight: '0px' },
    ],
    expect.anything(),
  );
  expect(moved[1]).toHaveBeenCalledWith([{ transform: 'translateX(176px)' }, { transform: 'none' }], expect.anything());
});
