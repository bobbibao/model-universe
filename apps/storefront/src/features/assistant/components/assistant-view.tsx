import { Icon } from '@mu/ui';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { AssistantChatIsland } from '../islands/assistant-chat.island';

const FEATURES = [
  { key: 'find', iconName: 'search' },
  { key: 'compare', iconName: 'columns' },
  { key: 'act', iconName: 'check' },
] as const;

/** The texts of the forms that a proposal may open. */
const NAMESPACES = [
  ...(['account', 'assistant', 'cancellation', 'checkout', 'refusals'] as const),
  ...(['requests', 'returns', 'reviewForm', 'reviewRewards', 'reviews'] as const),
];

export const AssistantView = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'assistant');
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10 lg:py-10">
      <div>
        <p className="hidden text-xs font-semibold tracking-widest text-brand uppercase sm:block">{t('eyebrow')}</p>
        <h1 className="text-title-sm font-semibold tracking-tight text-navy-950 sm:mt-2 sm:text-title-md">
          {t('title')}
        </h1>
        <p className="mt-2 hidden text-sm leading-6 text-muted sm:block">{t('intro')}</p>
        <ul className="mt-6 hidden space-y-5 lg:block">
          {FEATURES.map(({ key, iconName }) => (
            <li key={key} className="flex gap-3">
              <Icon name={iconName} size={20} className="mt-0.5 shrink-0 text-brand" />
              <div>
                <p className="text-sm font-semibold text-navy-950">{t(`features.${key}.title`)}</p>
                <p className="mt-0.5 text-sm leading-6 text-muted">{t(`features.${key}.note`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <section
        aria-label={t('name')}
        className="flex h-[calc(100dvh-16rem)] min-h-96 flex-col overflow-hidden rounded-panel border border-ivory-line bg-surface shadow-mu-sm"
      >
        <PageTexts locale={locale} namespaces={NAMESPACES}>
          <AssistantChatIsland />
        </PageTexts>
      </section>
    </div>
  );
};
