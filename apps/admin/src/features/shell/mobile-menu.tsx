import { type ReactNode, useEffect, useRef } from 'react';

/** Moves the focus into the menu that opened over the page, and back when it closes. */
export const MobileMenu = ({ children }: { readonly children: ReactNode }) => {
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    menu.current?.querySelector('button')?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);
  return <div ref={menu}>{children}</div>;
};
