'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Guards an editor with unsaved changes: closing or reloading the tab asks the browser's own question, and a click on
// any in-app link (sidebar, breadcrumb, header) is held until the user confirms leaving. `leave(href)` asks the same
// question for the editor's own exit button. With no changes everything navigates at once.
export default function useUnsavedChangesGuard(dirty: boolean, navigate: (href: string) => void) {
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    const hold = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // opens a new tab or window
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page
      event.preventDefault();
      event.stopPropagation();
      setPendingHref(url.pathname + url.search + url.hash);
    };
    // Capture phase: runs before the framework's link handler starts a client-side navigation.
    document.addEventListener('click', hold, true);
    return () => document.removeEventListener('click', hold, true);
  }, []);

  const leave = useCallback((href: string) => {
    if (dirtyRef.current) setPendingHref(href);
    else navigateRef.current(href);
  }, []);

  return {
    pendingHref,
    leave,
    stay: () => setPendingHref(null),
    // Leave without saving: the hook stops guarding first so the navigation is not held again.
    discardAndLeave: () => {
      const href = pendingHref;
      dirtyRef.current = false;
      setPendingHref(null);
      if (href) navigateRef.current(href);
    },
  };
}
