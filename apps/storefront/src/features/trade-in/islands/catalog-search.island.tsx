'use client';

import { Image, SearchBox } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useAsked } from '@/features/checkout/use-asked';
import { useRefusalText } from '@/lib/use-refusal-text';

const SHOWN = 8;

export interface ICatalogChoice {
  readonly id: number;
  readonly name: string;
  readonly hint: string;
  readonly imageUrl: string | null;
}

export interface ICatalogSearchIslandProps<TChoice extends ICatalogChoice> {
  readonly label: string;
  readonly placeholder: string;
  readonly search: (text: string) => Promise<readonly TChoice[]>;
  readonly onPick: (choice: TChoice) => void;
}

/** Finds a model of the shop: the first ones as soon as somebody comes here, others while they type. */
export const CatalogSearchIsland = <TChoice extends ICatalogChoice>({
  label,
  placeholder,
  search,
  onPick,
}: ICatalogSearchIslandProps<TChoice>) => {
  const t = useTranslations('tradeIn');
  const refusalText = useRefusalText();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const { answer, error, isAsking } = useAsked(isOpen ? { text: text.trim() } : null, (asked) => search(asked.text));
  const choices = answer?.slice(0, SHOWN) ?? [];

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink">
        {label}
      </label>
      <SearchBox
        id={id}
        value={text}
        placeholder={placeholder}
        clearLabel={t('clearSearch')}
        isLoading={isOpen && isAsking}
        autoComplete="off"
        onFocus={() => {
          setIsOpen(true);
        }}
        onValueChange={setText}
      />
      {isOpen && error !== undefined && !isAsking ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {refusalText(error)}
        </p>
      ) : null}
      {isOpen && answer ? (
        <p role="status" className="sr-only">
          {t('found', { count: choices.length })}
        </p>
      ) : null}
      {isOpen && answer && choices.length === 0 && !isAsking ? (
        <p className="mt-2 text-sm text-muted">{t('nothingFound')}</p>
      ) : null}
      {isOpen && choices.length > 0 ? (
        <ul className="mt-2 max-h-80 divide-y divide-ivory-line overflow-y-auto rounded-card border border-ivory-line bg-surface">
          {choices.map((choice) => (
            <li key={choice.id}>
              <button
                type="button"
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm hover:bg-brand-soft/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                onClick={() => {
                  onPick(choice);
                  setText('');
                  setIsOpen(false);
                }}
              >
                <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
                  {choice.imageUrl ? (
                    <Image src={choice.imageUrl} alt="" fit="contain" isFill sizes="40px" className="p-0.5" />
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium wrap-anywhere text-ink">{choice.name}</span>
                  <span className="block text-muted">{choice.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
