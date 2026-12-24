'use client';

import { Button, cn, Input } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FaqAccordionIsland } from '@/features/guides/islands/faq-accordion.island';
import { ServiceHelp } from '../components/service-help';
import type { IServiceQuestion } from '../data';

const TOPICS = ['faqAll', 'faqBuyback', 'faqHold', 'faqPawn', 'faqValuation'] as const;
type Topic = (typeof TOPICS)[number];

const TOPIC_OF = {
  ...{ 'buyback-flow': 'faqBuyback', 'imperfect-models': 'faqBuyback', 'cancel-policy': 'faqBuyback' },
  ...{ 'hold-policy': 'faqHold', 'pawn-safety': 'faqPawn' },
  ...{ 'valuation-criteria': 'faqValuation', 'payout-speed': 'faqValuation', 'remote-shipping': 'faqValuation' },
} as const satisfies Record<IServiceQuestion['id'], Topic>;

/** "giu hang" finds "giữ hàng". */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/đ/gi, 'd')
    .toLowerCase();

/** Every question about the services, by topic or by a few words. */
export const ServiceFaqIsland = ({ items }: { readonly items: readonly IServiceQuestion[] }) => {
  const t = useTranslations('serviceGuide');
  const [topic, setTopic] = useState<Topic>('faqAll');
  const [text, setText] = useState('');
  const wanted = fold(text.trim());
  const found = items.filter(({ badge, question, answer }) => fold(`${badge} ${question} ${answer}`).includes(wanted));
  const ofTopic = (chosen: Topic) => found.filter(({ id }) => chosen === 'faqAll' || TOPIC_OF[id] === chosen);
  const shown = ofTopic(topic);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="space-y-4">
        <Input
          type="search"
          value={text}
          aria-label={t('faqSearch')}
          placeholder={t('faqSearch')}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <div role="group" aria-label={t('faqTopics')} className="flex flex-wrap gap-2 lg:flex-col">
          {TOPICS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={topic === key}
              onClick={() => {
                setTopic(key);
              }}
              className={cn(
                'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control border px-3.5 text-sm font-medium transition-colors',
                topic === key
                  ? 'border-navy-950 bg-navy-950 text-white'
                  : 'border-ivory-line bg-surface text-ink hover:border-brand',
              )}
            >
              {t(key)}
              <span className="tabular-nums opacity-70">{ofTopic(key).length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-6">
        <p role="status" className="sr-only">
          {t('faqCount', { count: shown.length })}
        </p>
        {shown.length > 0 ? (
          <FaqAccordionIsland key={topic} items={shown} />
        ) : (
          <div className="rounded-card border border-ivory-line bg-surface p-6 text-center shadow-mu-sm">
            <p className="text-sm text-muted">{t('faqEmpty')}</p>
            <Button
              type="button"
              variant="secondary"
              className="mt-4"
              onClick={() => {
                setText('');
                setTopic('faqAll');
              }}
            >
              {t('faqShowAll')}
            </Button>
          </div>
        )}
        <ServiceHelp />
      </div>
    </div>
  );
};
