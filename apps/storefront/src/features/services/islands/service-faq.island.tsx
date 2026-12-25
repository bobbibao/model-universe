'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FaqAnswer } from '@/components/faq-answer';
import '@/components/faq.css';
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
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set(['buyback-flow']));
  const wanted = fold(text.trim());
  const found = items.filter(({ badge, question, answer }) => fold(`${question} ${answer} ${badge}`).includes(wanted));
  const ofTopic = (chosen: Topic) => found.filter(({ id }) => chosen === 'faqAll' || TOPIC_OF[id] === chosen);
  const shown = ofTopic(topic);
  const toggle = (id: string): void => {
    setOpenIds((current) =>
      current.has(id) ? new Set([...current].filter((other) => other !== id)) : new Set([...current, id]),
    );
  };

  return (
    <section className="sg-faq" aria-labelledby="faq-title">
      <header className="sg-faq-head">
        <div>
          <h2 id="faq-title">{t('faqTitle')}</h2>
          <p className="sg-faq-intro">{t('faqIntro')}</p>
        </div>
        <label className="sg-faq-search">
          <span className="sr-only">{t('faqSearch')}</span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7.5" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            placeholder={t('faqSearch')}
          />
          {text ? (
            <button
              type="button"
              onClick={() => {
                setText('');
              }}
              aria-label={t('faqClear')}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          ) : null}
        </label>
      </header>

      <div className="sg-faq-body">
        <div className="sg-faq-side">
          <div className="sg-faq-topics" role="group" aria-label={t('faqTopics')}>
            {TOPICS.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={topic === key}
                onClick={() => {
                  setTopic(key);
                }}
              >
                {t(key)}
                <span>{ofTopic(key).length}</span>
              </button>
            ))}
          </div>
          <ServiceHelp className="sg-faq-help" />
        </div>

        <div className="sg-faq-list">
          <p className="sr-only" role="status">
            {t('faqCount', { count: shown.length })}
          </p>
          {shown.length === 0 ? (
            <div className="sg-faq-empty">
              <p>{t('faqEmpty')}</p>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setTopic('faqAll');
                }}
              >
                {t('faqShowAll')}
              </button>
            </div>
          ) : (
            <div className="faq-list">
              {shown.map(({ id, badge, question, answer }) => (
                <article key={id} id={`faq-${id}`} className="faq-item" data-open={openIds.has(id)}>
                  <h3>
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={openIds.has(id)}
                      aria-controls={`faq-answer-${id}`}
                      onClick={() => {
                        toggle(id);
                      }}
                    >
                      <span className="faq-question">
                        {topic === 'faqAll' ? <small className="sg-faq-tag">{badge}</small> : null}
                        {question}
                      </span>
                      <span className="faq-icon" aria-hidden="true" />
                    </button>
                  </h3>
                  <div id={`faq-answer-${id}`} className="faq-panel">
                    <div>
                      <FaqAnswer text={answer} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
