import { type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Moves the focus into the menu that opened over the page, keeps Tab inside it, and returns focus when it closes. */
export const MobileMenu = ({ children }: { readonly children: ReactNode }) => {
  const menu = useRef<HTMLDivElement>(null);

  const focusableStops = (): HTMLElement[] =>
    [...(menu.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
      (element) => element.closest('[hidden]') === null,
    );

  useEffect(() => {
    const opener = document.activeElement;
    focusableStops()[0]?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Tab' || !menu.current) return;
    const stops = focusableStops();
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div ref={menu} role="dialog" aria-modal="true" aria-label="Điều hướng nhân viên" onKeyDown={handleKeyDown}>
      {children}
    </div>
  );
};
