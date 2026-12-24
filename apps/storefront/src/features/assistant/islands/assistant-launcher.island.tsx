'use client';

import { Icon, useToast } from '@mu/ui';
import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '@/i18n/config';
import { loadMessages } from '@/i18n/load-messages';
import type { StorefrontMessages } from '@/i18n/messages';
import { usePathname } from '@/i18n/navigation';
import { useRefusalText } from '@/lib/use-refusal-text';
import { useAssistant } from './assistant-provider.island';
import type { AssistantPanelIsland } from './assistant-panel.island';

interface IPanel {
  readonly Panel: typeof AssistantPanelIsland;
  readonly messages: StorefrontMessages;
}

const loadPanel = async (locale: Locale): Promise<IPanel> => {
  const [panel, messages] = await Promise.all([import('./assistant-panel.island'), loadMessages(locale)]);
  return { Panel: panel.AssistantPanelIsland, messages };
};

/** The page of the assistant is the conversation itself; somebody who signs in has something else to do. */
const isHiddenOn = (pathname: string): boolean => pathname === '/assistant' || pathname.startsWith('/auth/');

export interface IAssistantLauncherIslandProps {
  readonly locale: Locale;
  readonly label: string;
  readonly openLabel: string;
}

/** The button on every page. What it opens is loaded with the first press. */
export const AssistantLauncherIsland = ({ locale, label, openLabel }: IAssistantLauncherIslandProps) => {
  const pathname = usePathname();
  const { notify } = useToast();
  const problemText = useRefusalText('saved.refusals');
  const [panel, setPanel] = useState<IPanel>();
  const { isPanelOpen: isOpen, setIsPanelOpen: setIsOpen } = useAssistant();
  const isMissing = isOpen && panel === undefined;
  const close = useCallback((): void => {
    setIsOpen(false);
  }, [setIsOpen]);

  useEffect(() => {
    if (!isMissing) return;
    loadPanel(locale).then(setPanel, () => {
      setIsOpen(false);
      notify({ tone: 'danger', title: problemText(new TypeError('The assistant was not loaded.')) });
    });
  }, [isMissing, locale, setIsOpen, notify, problemText]);
  if (isHiddenOn(pathname)) return null;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={openLabel}
        onClick={() => {
          setIsOpen(true);
        }}
        className="fixed right-4 bottom-22 z-40 inline-flex h-13 min-w-13 cursor-pointer items-center justify-center gap-2 rounded-full bg-navy-950 px-4 text-sm font-semibold text-white shadow-mu-md transition-colors hover:bg-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:right-6 lg:bottom-6"
      >
        <Icon name="spark" size={20} className="text-brand-glow" />
        <span className="hidden sm:inline">{label}</span>
      </button>
      {panel && isOpen ? <panel.Panel locale={locale} messages={panel.messages} onClose={close} /> : null}
    </>
  );
};
