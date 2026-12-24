'use client';

import { Drawer } from '@mu/ui';
import { useSearchParams } from 'next/navigation';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/config';
import type { StorefrontMessages } from '@/i18n/messages';
import { AssistantChatIsland } from './assistant-chat.island';

const PanelDrawer = ({ onClose }: Pick<IAssistantPanelIslandProps, 'onClose'>) => {
  const t = useTranslations('assistant');
  const address = `${usePathname()}?${useSearchParams().toString()}`;
  const openedOn = useRef(address);

  // A link of the conversation led on: the drawer would hide where to.
  useEffect(() => {
    if (openedOn.current !== address) onClose();
  }, [address, onClose]);

  return (
    <Drawer
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      size="lg"
      title={t('name')}
      description={
        <>
          {t('panelNote')}{' '}
          <Link href="/assistant" className="font-semibold text-brand underline">
            {t('openPage')}
          </Link>
        </>
      }
      closeLabel={t('close')}
      bodyClassName="flex flex-col overflow-hidden p-0"
    >
      <AssistantChatIsland />
    </Drawer>
  );
};

export interface IAssistantPanelIslandProps {
  readonly locale: Locale;
  /** The page under the drawer has only its own texts. */
  readonly messages: StorefrontMessages;
  readonly onClose: () => void;
}

/** The conversation beside any page. */
export const AssistantPanelIsland = ({ locale, messages, onClose }: IAssistantPanelIslandProps) => (
  <NextIntlClientProvider locale={locale} messages={messages}>
    <PanelDrawer onClose={onClose} />
  </NextIntlClientProvider>
);
