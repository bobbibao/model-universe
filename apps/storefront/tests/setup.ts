import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { EventSourceStub } from './event-source-stub';

// On a busy build machine an answer takes more than the usual second to reach the page.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => {
  cleanup();
  EventSourceStub.open.clear();
});

// Nothing comes in live unless a test sends it: `EventSourceStub.send()`.
Object.defineProperty(globalThis, 'EventSource', { value: EventSourceStub, writable: true, configurable: true });

if (typeof window !== 'undefined') {
  // jsdom has no layout, so nothing scrolls.
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom knows the element of a dialog, not how it opens.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
  };
  // Nor does it know popovers.
  HTMLElement.prototype.showPopover = vi.fn(function showPopover(this: HTMLElement) {
    this.style.display = 'block';
  });
  HTMLElement.prototype.hidePopover = vi.fn(function hidePopover(this: HTMLElement) {
    this.style.display = '';
  });
  if (!('matchMedia' in window)) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }

  if (typeof globalThis.ResizeObserver === 'undefined') {
    class MockResizeObserver implements ResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    globalThis.ResizeObserver = MockResizeObserver;
  }

  if (typeof globalThis.IntersectionObserver === 'undefined') {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly scrollMargin = '';
      readonly thresholds = [0];
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
    }
    globalThis.IntersectionObserver = MockIntersectionObserver;
  }
}
