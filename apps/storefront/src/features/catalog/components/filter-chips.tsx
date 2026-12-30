import { useTranslations } from 'next-intl';

export interface IFilterChip<TSearch> {
  readonly key: string;
  readonly label: string;
  /** The search without it. */
  readonly without: TSearch;
}

export interface IFilterChipsProps<TSearch> {
  readonly chips: readonly IFilterChip<TSearch>[];
  readonly onChange: (search: TSearch) => void;
  readonly onReset: () => void;
}

/** Every filter in use, each with a way to take it off, and one to take off all of them. */
export const FilterChips = <TSearch extends object>({ chips, onChange, onReset }: IFilterChipsProps<TSearch>) => {
  const t = useTranslations('commerceUX');
  if (chips.length === 0) return null;
  return (
    <div className="catalog-applied" role="group" aria-label={t('appliedFilters')}>
      {chips.map(({ key, label, without }) => (
        <button
          type="button"
          key={key}
          onClick={() => {
            onChange({ ...without, page: 1 });
          }}
          aria-label={t('removeFilter', { name: label })}
        >
          {label}
          <span aria-hidden="true">×</span>
        </button>
      ))}
      <button type="button" className="catalog-clear" onClick={onReset}>
        {t('clearFilters')}
      </button>
    </div>
  );
};
