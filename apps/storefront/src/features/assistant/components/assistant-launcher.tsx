'use client';

import { useEffect, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import '../styles/assistant-launcher.css';
import { useAssistant } from './assistant-provider';

/** Its own page, somebody who signs in, and the bag, where the order button stands in the same corner. */
const HIDDEN_ON = /^\/(?:assistant|auth|cart)(?:\/|$)/;

/** How far above the foot of the window the button stands. */
const FOOT_MARGIN = '0px 0px -24px 0px';

export interface IAssistantLauncherProps {
  readonly label: string;
}

/** The one floating button of the pages. On phones the assistant is in the navigation instead. */
export const AssistantLauncher = ({ label }: IAssistantLauncherProps) => {
  const pathname = usePathname();
  const { setIsPanelOpen } = useAssistant();
  const [isAtFooter, setIsAtFooter] = useState(false);

  // Nothing may cover the footer.
  useEffect(() => {
    const footer = document.querySelector('.mu-footer');
    if (!footer) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsAtFooter(entries.at(-1)?.isIntersecting ?? false);
      },
      { rootMargin: FOOT_MARGIN },
    );
    observer.observe(footer);
    return () => {
      observer.disconnect();
    };
  }, []);

  if (HIDDEN_ON.test(pathname)) return null;
  return (
    <button
      type="button"
      className="agent-launcher"
      data-away={String(isAtFooter)}
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      onClick={() => {
        setIsPanelOpen(true);
      }}
    >
      <img src="/brand/logo-color.webp" alt="" width={50} height={50} className="agent-launcher-logo" aria-hidden />
    </button>
  );
};
