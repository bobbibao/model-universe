'use client';

import { Badge, Icon } from '@mu/ui';
import { useState } from 'react';

export interface IFaqAccordionItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly badge?: string | undefined;
}

export interface IFaqAccordionIslandProps {
  readonly items: readonly IFaqAccordionItem[];
}

export const FaqAccordionIsland = ({ items }: IFaqAccordionIslandProps) => {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  return (
    <div className="divide-y divide-ivory-line overflow-hidden rounded-card border border-ivory-line bg-surface shadow-mu-sm">
      {items.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `faq-panel-${item.id}`;
        const buttonId = `faq-trigger-${item.id}`;

        return (
          <div key={item.id}>
            <h3 className="m-0">
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => {
                  setOpenId(isOpen ? null : item.id);
                }}
                className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-base font-medium text-ink transition-colors hover:bg-fill/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
              >
                <span className="flex flex-wrap items-center gap-2.5">
                  {item.badge ? (
                    <Badge tone="navy" appearance="soft" size="sm">
                      {item.badge}
                    </Badge>
                  ) : null}
                  <span>{item.question}</span>
                </span>
                <Icon
                  name="chevron-down"
                  size={18}
                  className={`shrink-0 text-muted transition-transform duration-150 ${isOpen ? 'rotate-180 text-brand' : ''}`}
                />
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="px-5 pb-5 text-sm leading-relaxed text-muted"
            >
              {item.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
};
