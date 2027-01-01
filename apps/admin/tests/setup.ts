import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { EventSourceStub } from './event-source-stub';

// The pages are loaded when they are opened; on a busy build machine the first one takes more than the usual second.
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => {
  cleanup();
  EventSourceStub.open.clear();
});

class ResizeObserverStub implements ResizeObserver {
  public disconnect(): void {
    return;
  }

  public observe(): void {
    return;
  }

  public unobserve(): void {
    return;
  }
}

class IntersectionObserverStub implements IntersectionObserver {
  public readonly root: Element | Document | null = null;
  public readonly rootMargin = '0px';
  public readonly scrollMargin = '0px';
  public readonly thresholds: readonly number[] = [0];

  public disconnect(): void {
    return;
  }

  public observe(): void {
    return;
  }

  public takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  public unobserve(): void {
    return;
  }
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub;
}

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = IntersectionObserverStub;
}

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  const createMediaQueryList = (query: string): Record<string, unknown> => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  });

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: createMediaQueryList,
  });
}

if (typeof Element !== 'undefined') {
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => undefined;
  }
  if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = () => undefined;
  }
  if (typeof Element.prototype.releasePointerCapture !== 'function') {
    Element.prototype.releasePointerCapture = () => undefined;
  }
}

if (typeof HTMLElement !== 'undefined') {
  if (typeof HTMLElement.prototype.showPopover !== 'function') {
    HTMLElement.prototype.showPopover = () => undefined;
  }
  if (typeof HTMLElement.prototype.hidePopover !== 'function') {
    HTMLElement.prototype.hidePopover = () => undefined;
  }
}

// A page may still ask for something after its test took the fake API away. That request has no answer; without this
// it would reach for a real server, and its failure would count against the next test.
globalThis.fetch = () => new Promise<Response>(() => undefined);

// Nothing comes in live unless a test sends it: `EventSourceStub.send()`.
Object.defineProperty(globalThis, 'EventSource', { value: EventSourceStub, writable: true, configurable: true });
