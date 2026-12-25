import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { SuggestQuestionIsland } from '../islands/ask-about.island';
import { AssistantChatIsland } from '../islands/assistant-chat.island';

/** With those of the bag and of a return, which a proposal may need. */
const NAMESPACES = ['assistant', 'assistantActions', 'checkout', 'refusals', 'requests', 'returns'] as const;

export const AssistantView = ({ locale }: { readonly locale: Locale }) => {
  const t = textsFor(locale, 'assistant');
  return (
    <div className="agent-workspace customer-agent">
      <aside className="agent-workspace-intro">
        <span className="agent-eyebrow">{t('workspaceEyebrow')}</span>
        <h1>{t('workspaceTitle')}</h1>
        <p>{t('workspaceDescription')}</p>
        <div className="agent-workspace-features">
          <div>
            <span>01</span>
            <strong>{t('featureFind')}</strong>
            <p>{t('featureFindNote')}</p>
          </div>
          <div>
            <span>02</span>
            <strong>{t('featureCompare')}</strong>
            <p>{t('featureCompareNote')}</p>
          </div>
          <div>
            <span>03</span>
            <strong>{t('featureAct')}</strong>
            <p>{t('featureActNote')}</p>
          </div>
        </div>
        <SuggestQuestionIsland label={t('findTitle')} question={t('findPrompt')} />
        <Link className="agent-text-button" href="/cua-hang">
          {t('explore')}
        </Link>
        <Link className="agent-text-button" href="/account/assistant">
          {textsFor(locale, 'assistantMemory')('title')}
        </Link>
      </aside>
      <section className="agent-workspace-chat" aria-label={t('workspaceLabel')}>
        <header className="agent-panel-header">
          <div className="agent-avatar" aria-hidden="true">
            ✦
          </div>
          <div>
            <h2>{t('name')}</h2>
            <p>{t('workspaceNote')}</p>
          </div>
          <span className="agent-store-badge">{t('storeScope')}</span>
        </header>
        <PageTexts locale={locale} namespaces={NAMESPACES}>
          <AssistantChatIsland isFull />
        </PageTexts>
      </section>
    </div>
  );
};
