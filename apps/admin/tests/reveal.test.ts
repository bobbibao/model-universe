import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE, changeAppearance, readAppearance } from '../src/features/appearance/utils/appearance';
import { revealTheme } from '../src/features/appearance/utils/reveal';

const page = document.documentElement;

const stubBrowser = () => {
  const changedIn: boolean[] = [];
  const start = vi.fn((change: () => void) => {
    changedIn.push(page.classList.contains('theme-reveal'));
    change();
    return { ready: Promise.resolve(), finished: Promise.resolve() };
  });
  const animate = vi.fn();
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  Object.assign(document, { startViewTransition: start });
  Object.assign(page, { animate });
  return { start, animate, changedIn };
};

const buttonAt = (left: number, top: number): HTMLButtonElement => {
  const button = document.createElement('button');
  button.getBoundingClientRect = () => new DOMRect(left, top, 40, 40);
  return button;
};

afterEach(() => {
  changeAppearance(DEFAULT_APPEARANCE);
  Reflect.deleteProperty(document, 'startViewTransition');
  Reflect.deleteProperty(page, 'animate');
  vi.unstubAllGlobals();
});

describe('another ground', () => {
  it('opens as a circle from the button to the farthest corner', async () => {
    const { animate, changedIn } = stubBrowser();
    vi.stubGlobal('innerWidth', 320);
    vi.stubGlobal('innerHeight', 420);
    revealTheme('dark', buttonAt(0, 0));
    expect(readAppearance().theme).toBe('dark');
    expect(page).toHaveClass('dark');
    expect(changedIn).toEqual([true]);
    await vi.waitFor(() => {
      expect(animate).toHaveBeenCalledWith(
        { clipPath: ['circle(0px at 20px 20px)', 'circle(500px at 20px 20px)'] },
        expect.objectContaining({ pseudoElement: '::view-transition-new(root)' }),
      );
      expect(page).not.toHaveClass('theme-reveal');
    });
  });

  it('comes at once for who asked for calm, and where nothing changes to the eye', () => {
    const { start } = stubBrowser();
    revealTheme('system', buttonAt(0, 0));
    expect(readAppearance().theme).toBe('system');
    changeAppearance({ motion: 'calm' });
    revealTheme('dark', buttonAt(0, 0));
    expect(page).toHaveClass('dark');
    expect(start).not.toHaveBeenCalled();
  });
});
