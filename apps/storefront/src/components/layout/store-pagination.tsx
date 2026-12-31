import { useTranslations } from 'next-intl';
import { LineIcon } from '../icons/line-icon';

const pagesAround = (current: number, last: number): readonly (number | 'gap')[] => {
  const visible = [...new Set([1, last, current - 1, current, current + 1])]
    .filter((page) => page >= 1 && page <= last)
    .toSorted((a, b) => a - b);
  return visible.flatMap((page, index) => (page - (visible[index - 1] ?? page) > 1 ? ['gap' as const, page] : [page]));
};

export interface IStorePaginationProps {
  readonly page: number;
  readonly perPage: number;
  readonly total: number;
  /** What the list counts. */
  readonly unit?: 'items' | 'orders';
  readonly onPageChange: (page: number) => void;
}

/** Where one is in a long list, and the way to its other pages. A list of one page has none. */
export const StorePagination = ({ page, perPage, total, unit = 'items', onPageChange }: IStorePaginationProps) => {
  const t = useTranslations('common');
  const last = Math.ceil(total / perPage);
  if (last <= 0 || (last <= 1 && page <= 1)) return null;
  const isBeyond = page > last;
  const from = (page - 1) * perPage + 1;
  const range = { from, to: Math.min(page * perPage, total), total };
  return (
    <nav className="store-pagination" aria-label={t('pagination')}>
      <p className="store-pagination-summary">
        <strong>{t('pagePosition', { page, total: last })}</strong>
        {from <= total ? <span>{t(unit === 'orders' ? 'orderRange' : 'itemRange', range)}</span> : null}
      </p>
      <div className="store-pagination-dock">
        <button
          type="button"
          className="store-pagination-direction is-previous"
          aria-label={t('previous')}
          disabled={page <= 1}
          onClick={() => {
            onPageChange(isBeyond ? last : page - 1);
          }}
        >
          <LineIcon name="arrow" size={17} />
          <span>{t('previous')}</span>
        </button>
        <ol>
          {pagesAround(isBeyond ? last : page, last).map((item, index) =>
            item === 'gap' ? (
              <li key={`gap-${String(index)}`} className="store-pagination-gap" aria-hidden="true">
                …
              </li>
            ) : (
              <li key={item} data-near={Math.abs(item - (isBeyond ? last : page)) <= 1}>
                <button
                  type="button"
                  aria-label={t('goToPage', { page: item })}
                  aria-current={item === page ? 'page' : undefined}
                  onClick={() => {
                    if (item !== page) onPageChange(item);
                  }}
                >
                  {item}
                </button>
              </li>
            ),
          )}
        </ol>
        <button
          type="button"
          className="store-pagination-direction"
          aria-label={t('next')}
          disabled={page >= last}
          onClick={() => {
            onPageChange(page + 1);
          }}
        >
          <span>{t('next')}</span>
          <LineIcon name="arrow" size={17} />
        </button>
      </div>
    </nav>
  );
};
