'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/toast';
import type { Locale } from '@/i18n/config';
import { loadMessages } from '@/i18n/load-messages';
import type { StorefrontMessages } from '@/i18n/messages';
import { usePathname } from '@/i18n/navigation';
import { useRefusalText } from '@/lib/use-refusal-text';
import type { AssistantPanelIsland } from './assistant-panel.island';
import { useAssistant } from './assistant-provider.island';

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
  readonly note?: string | undefined;
}

/** The floating assistant launcher matching today's agent-launcher button. */
export const AssistantLauncherIsland = ({ locale, label, openLabel, note }: IAssistantLauncherIslandProps) => {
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
      {isOpen && panel ? (
        <panel.Panel locale={locale} messages={panel.messages} onClose={close} />
      ) : (
        <button
          type="button"
          className="agent-launcher"
          aria-haspopup="dialog"
          aria-label={openLabel}
          onClick={() => {
            setIsOpen(true);
          }}
        >
          <span aria-hidden="true" className="agent-spark">
            ✦
          </span>
          <span>
            <strong>{label}</strong>
            {note ? <small>{note}</small> : null}
          </span>
        </button>
      )}
    </>
  );
};
