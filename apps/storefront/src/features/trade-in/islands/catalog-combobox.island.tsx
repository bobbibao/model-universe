'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { ProductImage } from '@/components/product-image';
import { ServiceIcon } from '../components/service-icon';

const TYPING_PAUSE_MS = 200;

export interface ICatalogChoice {
  readonly id: number;
  readonly name: string;
  readonly hint: string;
  readonly imageUrl: string | null;
  readonly price?: string;
}

type Found<TChoice> =
  { readonly state: 'loading' | 'failed' } | { readonly state: 'found'; readonly choices: readonly TChoice[] };

/** Asks the shop while the list is open: at once for the popular ones, after a pause while somebody types. */
const useFound = <TChoice,>(
  isOpen: boolean,
  text: string,
  search: (text: string) => Promise<readonly TChoice[]>,
): { readonly found: Found<TChoice>; readonly retry: () => void } => {
  const [found, setFound] = useState<Found<TChoice>>({ state: 'loading' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!isOpen) return undefined;
    let isCurrent = true;
    const show = (next: Found<TChoice>): void => {
      if (isCurrent) setFound(next);
    };
    show({ state: 'loading' });
    const timer = setTimeout(
      () => {
        search(text).then(
          (choices) => {
            show({ state: 'found', choices });
          },
          () => {
            show({ state: 'failed' });
          },
        );
      },
      text === '' ? 0 : TYPING_PAUSE_MS,
    );
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isOpen, text, search, round]);

  return {
    found,
    retry: () => {
      setRound((count) => count + 1);
    },
  };
};

export interface ICatalogComboboxIslandProps<TChoice extends ICatalogChoice> {
  readonly label: string;
  /** Keeps its identity between renders. */
  readonly search: (text: string) => Promise<readonly TChoice[]>;
  readonly onPick: (choice: TChoice) => void;
  /** Lets the customer name something the shop does not know. */
  readonly onCreate?: (name: string) => void;
}

/** A list of the shop's models to choose from or to search: arrows and Enter pick, Escape closes. */
export const CatalogComboboxIsland = <TChoice extends ICatalogChoice>({
  label,
  search,
  onPick,
  onCreate,
}: ICatalogComboboxIslandProps<TChoice>) => {
  const t = useTranslations('serviceForm');
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const query = text.trim();
  const { found, retry } = useFound(isOpen, query, search);
  const choices = found.state === 'found' ? found.choices : [];
  const activeChoice = choices[active];

  useEffect(() => {
    setActive(0);
  }, [found]);
  useEffect(() => {
    const closeOutside = ({ target }: PointerEvent): void => {
      if (target instanceof Node && !root.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, []);
  useEffect(() => {
    if (activeChoice)
      document.getElementById(`${id}-option-${String(activeChoice.id)}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeChoice, id]);

  const close = (): void => {
    setText('');
    setIsOpen(false);
  };
  const pick = (choice: TChoice): void => {
    onPick(choice);
    close();
  };
  const moveTo = (index: number): void => {
    setIsOpen(true);
    setActive(Math.max(0, Math.min(index, choices.length - 1)));
  };
  const keys: Readonly<Record<string, (() => void) | undefined>> = {
    ArrowDown: () => {
      moveTo(isOpen ? active + 1 : 0);
    },
    ArrowUp: () => {
      moveTo(isOpen ? active - 1 : choices.length - 1);
    },
    Escape: () => {
      setIsOpen(false);
    },
    ...(isOpen &&
      activeChoice && {
        Enter: () => {
          pick(activeChoice);
        },
      }),
  };

  return (
    <div
      className="cc-field"
      ref={root}
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setIsOpen(false);
      }}
    >
      <label className="cc-label" htmlFor={`${id}-input`}>
        {label}
      </label>
      <div className={`cc-box${isOpen ? ' is-open' : ''}`}>
        <span className="cc-search-icon">
          <ServiceIcon name="search" size={18} />
        </span>
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-busy={isOpen && found.state === 'loading'}
          aria-activedescendant={isOpen && activeChoice ? `${id}-option-${String(activeChoice.id)}` : undefined}
          autoComplete="off"
          maxLength={255}
          value={text}
          placeholder={t('catalog.search')}
          onFocus={() => {
            setIsOpen(true);
          }}
          onClick={() => {
            setIsOpen(true);
          }}
          onChange={(event) => {
            setText(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            const act = keys[event.key];
            if (!act) return;
            event.preventDefault();
            act();
          }}
        />
        <button
          className="cc-caret"
          type="button"
          aria-label={t(isOpen ? 'catalog.close' : 'catalog.open')}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => {
            setIsOpen(!isOpen);
          }}
        >
          <ServiceIcon name="chevron" size={16} />
        </button>
      </div>
      {isOpen && (
        <div className="cc-list">
          {query === '' && choices.length > 0 && <p className="cc-hint">{t('catalog.popular')}</p>}
          {found.state === 'loading' && (
            <p className="cc-status" role="status">
              {t('loading')}
            </p>
          )}
          {found.state === 'failed' && (
            <div className="cc-status" role="status">
              <span>{t('catalog.failed')}</span>
              <button type="button" onClick={retry}>
                {t('retry')}
              </button>
            </div>
          )}
          {found.state === 'found' && choices.length === 0 && <p className="cc-status">{t('catalog.none')}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {choices.map((choice, index) => (
              <li
                key={choice.id}
                id={`${id}-option-${String(choice.id)}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'is-active' : undefined}
                onMouseEnter={() => {
                  setActive(index);
                }}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  pick(choice);
                }}
              >
                <span className="cc-thumb">
                  <ProductImage src={choice.imageUrl} alt="" sizes="44px" className="object-contain" />
                </span>
                <span className="cc-option-copy">
                  <strong>{choice.name}</strong>
                  <small>{choice.hint}</small>
                </span>
                {choice.price === undefined ? null : <span className="cc-option-price">{choice.price}</span>}
              </li>
            ))}
          </ul>
          {onCreate && (
            <button
              type="button"
              className="cc-create-manual"
              onClick={() => {
                onCreate(query);
                close();
              }}
            >
              <ServiceIcon name="edit" size={17} />
              <span>
                <strong>{t('catalog.createTitle')}</strong>
                <small>{query ? t('catalog.createNamed', { name: query }) : t('catalog.createHint')}</small>
              </span>
              <ServiceIcon name="arrow" size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
