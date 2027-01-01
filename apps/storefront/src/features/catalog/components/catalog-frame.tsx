import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { StorePagination } from '@/components/layout/store-pagination';
import { ProductGridSkeleton } from './product-grid';

/** From here the filters stand beside the products, open. */
const DESKTOP = '(min-width: 1024px)';

const useFiltersOpen = (): readonly [boolean, (isOpen: boolean) => void] => {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const media = globalThis.matchMedia(DESKTOP);
    const sync = (): void => {
      setIsOpen(media.matches);
    };
    sync();
    media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
    };
  }, []);
  return [isOpen, setIsOpen];
};

const scrollToTop = (): void => {
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: isStill ? 'auto' : 'smooth' });
};

export interface ICatalogFrameProps {
  readonly title: string;
  /** Between the title and the list. */
  readonly intro?: ReactNode;
  readonly texts: {
    readonly list: string;
    readonly results: string;
    readonly loadFailed: string;
    readonly empty: string;
    readonly emptyHint: string;
  };
  /** `null` when the shop did not answer. */
  readonly found: {
    readonly items: readonly unknown[];
    readonly page: number;
    readonly perPage: number;
    readonly total: number;
  } | null;
  /** Goods on their way; so many places are kept. */
  readonly perPage: number;
  readonly isLoading: boolean;
  /** The words, the order and the filters in use. */
  readonly toolbar: ReactNode;
  readonly filters: ReactNode;
  readonly onPageChange: (page: number) => void;
  readonly onRetry: () => void;
  readonly onReset: () => void;
  /** The goods of this page; not shown while there is none. */
  readonly children: ReactNode;
}

/** A list of goods with its filters: beside it on a wide screen, folded above it on a phone. */
export const CatalogFrame = ({
  title,
  intro,
  texts,
  found,
  perPage,
  isLoading,
  toolbar,
  filters,
  onPageChange,
  onRetry,
  onReset,
  children,
}: ICatalogFrameProps) => {
  const t = useTranslations('catalog');
  const tCommon = useTranslations('common');
  const tUx = useTranslations('commerceUX');
  const [isFiltersOpen, setIsFiltersOpen] = useFiltersOpen();
  const isEmpty = found?.items.length === 0;
  return (
    <div className="mu-wrap catalog-page">
      <header className="catalog-page-header">
        <h1 className="mu-heading">{title}</h1>
        {found === null && !isLoading ? null : (
          <p role="status" aria-live="polite" className="catalog-results">
            {isLoading ? tCommon('loading') : texts.results}
          </p>
        )}
      </header>
      {intro}
      <div className="catalog-layout">
        <section className="catalog-main" aria-label={texts.list} aria-busy={isLoading}>
          {toolbar}
          {found === null && !isLoading ? (
            <div role="alert" className="catalog-error">
              <p>{texts.loadFailed}</p>
              <button type="button" className="mu-button mu-button-secondary" onClick={onRetry}>
                {tCommon('retry')}
              </button>
            </div>
          ) : null}
          {isLoading ? <ProductGridSkeleton count={perPage} /> : null}
          {!isLoading && isEmpty ? (
            <div className="catalog-empty">
              <LineIcon name="search" size={32} />
              <h2>{texts.empty}</h2>
              <p>{texts.emptyHint}</p>
              <button type="button" className="mu-button" onClick={onReset}>
                {tUx('clearFilters')}
              </button>
            </div>
          ) : null}
          {!isLoading && found && !isEmpty ? children : null}
          {found === null ? null : (
            <StorePagination
              page={found.page}
              perPage={found.perPage}
              total={found.total}
              onPageChange={(page) => {
                onPageChange(page);
                scrollToTop();
              }}
            />
          )}
        </section>
        <aside className="catalog-sidebar" aria-label={t('filters')}>
          <details
            className="catalog-mobile-filters"
            open={isFiltersOpen}
            onToggle={(event) => {
              setIsFiltersOpen(event.currentTarget.open);
            }}
          >
            <summary>
              <LineIcon name="chart" size={18} />
              {t('filters')}
            </summary>
            {filters}
          </details>
        </aside>
      </div>
    </div>
  );
};
