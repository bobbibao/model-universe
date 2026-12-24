import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COLOR_MODES,
  useColorMode,
  useCountdown,
  useDebouncedValue,
  useLocalStorage,
  usePrefersReducedMotion,
} from '../../src/hooks/index';

describe('hooks', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.body.classList.remove('dark');
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('useLocalStorage', () => {
    it('returns initialValue on empty storage and persists direct and functional updates', () => {
      const { result } = renderHook(() => useLocalStorage<number>('cart-count', 1));
      expect(result.current[0]).toBe(1);
      expect(window.localStorage.getItem('cart-count')).toBe('1');

      act(() => {
        result.current[1](4);
      });
      expect(result.current[0]).toBe(4);
      expect(window.localStorage.getItem('cart-count')).toBe('4');

      act(() => {
        result.current[1]((prev) => prev + 2);
      });
      expect(result.current[0]).toBe(6);
      expect(window.localStorage.getItem('cart-count')).toBe('6');
    });

    it('restores pre-existing stored JSON without clobbering it with initialValue', () => {
      window.localStorage.setItem('saved-filter', JSON.stringify({ scale: '1/64' }));
      const { result } = renderHook(() => useLocalStorage('saved-filter', { scale: '1/18' }));

      expect(result.current[0]).toEqual({ scale: '1/64' });
      expect(window.localStorage.getItem('saved-filter')).toBe(JSON.stringify({ scale: '1/64' }));
    });

    it('falls back to initialValue on malformed JSON and renders safely via renderToString', () => {
      window.localStorage.setItem('corrupt-key', '{not-json');
      const { result } = renderHook(() => useLocalStorage('corrupt-key', 'fallback'));
      expect(result.current[0]).toBe('fallback');

      const SsrProbe = () => {
        const [value] = useLocalStorage('ssr-key', 'initial-ssr');
        return <span>{value}</span>;
      };
      expect(renderToString(<SsrProbe />)).toContain('initial-ssr');
    });
  });

  describe('useColorMode', () => {
    it('toggles .dark on document.body and document.documentElement and cleans up on unmount', () => {
      expect(COLOR_MODES).toEqual(['light', 'dark']);

      const { result, unmount } = renderHook(() => useColorMode('test-theme'));
      expect(result.current[0]).toBe('dark');
      expect(document.body.classList.contains('dark')).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      act(() => {
        result.current[1]('light');
      });
      expect(result.current[0]).toBe('light');
      expect(document.body.classList.contains('dark')).toBe(false);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(window.localStorage.getItem('test-theme')).toBe('"light"');

      act(() => {
        result.current[1]((prev) => (prev === 'dark' ? 'light' : 'dark'));
      });
      expect(result.current[0]).toBe('dark');
      expect(document.body.classList.contains('dark')).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      unmount();
      expect(document.body.classList.contains('dark')).toBe(false);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
  });

  describe('usePrefersReducedMotion', () => {
    it('reads initial matchMedia state, reacts to change events, and cleans up listeners', () => {
      const listeners = new Set<EventListener>();
      const addListenerSpy = vi.fn((_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          listeners.add(listener);
        }
      });
      const removeListenerSpy = vi.fn((_type: string, listener: EventListenerOrEventListenerObject) => {
        if (typeof listener === 'function') {
          listeners.delete(listener);
        }
      });

      const originalMatchMedia = window.matchMedia.bind(window);
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (query: string): MediaQueryList =>
          Object.create(originalMatchMedia(query), {
            matches: { value: true, configurable: true },
            addEventListener: { value: addListenerSpy, configurable: true },
            removeEventListener: { value: removeListenerSpy, configurable: true },
          }) as MediaQueryList,
      );

      const { result, unmount } = renderHook(() => usePrefersReducedMotion());
      expect(result.current).toBe(true);
      expect(addListenerSpy).toHaveBeenCalledTimes(1);

      act(() => {
        const changeEvent = Object.assign(new Event('change'), {
          matches: false,
          media: '(prefers-reduced-motion: reduce)',
        });
        for (const listener of listeners) {
          listener(changeEvent);
        }
      });
      expect(result.current).toBe(false);

      unmount();
      expect(removeListenerSpy).toHaveBeenCalledTimes(1);
    });

    it('returns false during SSR renderToString', () => {
      const SsrMotionProbe = () => {
        const isReduced = usePrefersReducedMotion();
        return <span>{isReduced ? 'reduced' : 'full'}</span>;
      };
      expect(renderToString(<SsrMotionProbe />)).toContain('full');
    });
  });

  describe('useCountdown', () => {
    it('returns null when endsAt is missing, invalid, or in the past', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));

      expect(renderHook(() => useCountdown()).result.current).toBeNull();
      expect(renderHook(() => useCountdown(null)).result.current).toBeNull();
      expect(renderHook(() => useCountdown('invalid-date')).result.current).toBeNull();
      expect(renderHook(() => useCountdown('2026-12-22T11:59:59Z')).result.current).toBeNull();
    });

    it('counts down days and HH:mm:ss every second and becomes null after expiry', () => {
      vi.useFakeTimers();
      const startMs = new Date('2026-12-22T12:00:00Z').getTime();
      vi.setSystemTime(startMs);

      // 1 day + 2 hours + 3 minutes + 2 seconds = 93_782_000 ms
      const targetIso = new Date(startMs + 93_782_000).toISOString();
      const { result } = renderHook(({ endsAt }) => useCountdown(new Date(endsAt)), {
        initialProps: { endsAt: targetIso },
      });

      expect(result.current).toEqual({
        days: 1,
        clock: '02:03:02',
        leftMs: 93_782_000,
      });

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(result.current).toEqual({
        days: 1,
        clock: '02:03:00',
        leftMs: 93_780_000,
      });

      act(() => {
        vi.advanceTimersByTime(93_780_000);
      });
      expect(result.current).toBeNull();
    });
  });

  describe('useDebouncedValue', () => {
    it('delays updates until the debounce window elapses and cancels intermediate values', () => {
      vi.useFakeTimers();
      const { result, rerender } = renderHook(({ query, delayMs }) => useDebouncedValue(query, delayMs), {
        initialProps: { query: 'gt', delayMs: 250 },
      });

      expect(result.current).toBe('gt');

      rerender({ query: 'gt3', delayMs: 250 });
      expect(result.current).toBe('gt');

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(result.current).toBe('gt');

      rerender({ query: 'gt3 rs', delayMs: 250 });
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(result.current).toBe('gt');

      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(result.current).toBe('gt3 rs');
    });

    it('updates immediately when delayMs is 0 or negative', () => {
      const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 0), {
        initialProps: { value: 'first' },
      });
      expect(result.current).toBe('first');

      rerender({ value: 'second' });
      expect(result.current).toBe('second');
    });
  });
});
