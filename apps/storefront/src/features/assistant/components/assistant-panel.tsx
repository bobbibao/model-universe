import { LineIcon } from '@/components/icons/line-icon';
import { MascotFace } from '@/components/brand/mascot-face';
import { useSearchParams } from 'next/navigation';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Locale } from '@/i18n/config';
import type { StorefrontMessages } from '@/i18n/messages';
import { Link, usePathname } from '@/i18n/navigation';
import { lockPageScroll } from '@/lib/dom/scroll-lock';
import { AssistantChat } from './assistant-chat';

const PanelDrawer = ({ onClose }: Pick<IAssistantPanelProps, 'onClose'>) => {
  const t = useTranslations('assistant');
  const address = `${usePathname()}?${useSearchParams().toString()}`;
  const openedOn = useRef(address);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  // A link of the conversation led on: the drawer would hide where to.
  useEffect(() => {
    if (openedOn.current !== address) onClose();
  }, [address, onClose]);

  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = panel.current;
    element?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    const isMobile = globalThis.matchMedia('(max-width: 639px)').matches;
    const unlock = isMobile ? lockPageScroll() : undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab' || !element) return;
      const focusable = Array.from(
        element.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea, input, select, summary'),
      ).filter((item) => item.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    element?.addEventListener('keydown', onKeyDown);
    return () => {
      element?.removeEventListener('keydown', onKeyDown);
      unlock?.();
      previous?.focus();
    };
  }, []);

  return (
    <>
      <div className="agent-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        className="customer-agent agent-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-agent-title"
      >
        <header className="agent-panel-header">
          <MascotFace size={48} />
          <div>
            <h2 id="customer-agent-title">{t('name')}</h2>
            <p>{t('panelNote')}</p>
          </div>
          <Link href="/assistant" onClick={onClose} title={t('openWorkspace')} aria-label={t('openWorkspace')}>
            <LineIcon name="expand" size={18} />
          </Link>
          <button type="button" onClick={onClose} aria-label={t('closePanel')}>
            <LineIcon name="close" size={18} />
          </button>
        </header>
        <AssistantChat />
      </div>
    </>
  );
};

export interface IAssistantPanelProps {
  readonly locale: Locale;
  /** The page under the drawer has only its own texts. */
  readonly messages: StorefrontMessages;
  readonly onClose: () => void;
}

/** The conversation beside any page. */
export const AssistantPanel = ({ locale, messages, onClose }: IAssistantPanelProps) => (
  <NextIntlClientProvider locale={locale} messages={messages}>
    <PanelDrawer onClose={onClose} />
  </NextIntlClientProvider>
);
