import { cn, FormPageSection, Money, StatCard } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { IInsight } from '../utils/insights';
import { changePercent, countText } from '../utils/report';
import { percentText, type RankedProduct, shareOf, type Slice } from '../utils/statistics';

interface ISectionProps {
  readonly title: string;
  readonly note?: string;
  readonly children: ReactNode;
}

export const Section = ({ title, note, children }: ISectionProps) => (
  <section className="space-y-3">
    <h2 className="flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
      {title}
      {note ? <span className="text-xs font-normal text-muted dark:text-bodydark">{note}</span> : null}
    </h2>
    {children}
  </section>
);

/** Two cards beside each other where there is room. */
export const Pair = ({ children, isWideFirst = false }: { children: ReactNode; isWideFirst?: boolean }) => (
  <div
    className={cn(
      'grid grid-cols-1 items-start gap-4',
      isWideFirst ? 'xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : 'xl:grid-cols-2',
    )}
  >
    {children}
  </div>
);

export interface IFigure {
  readonly label: string;
  readonly now: number | null;
  /** `undefined` where a comparison means nothing. */
  readonly before?: number | null;
  readonly detail?: string;
  readonly unit?: 'money' | 'percent';
  readonly isLowerBetter?: boolean;
  readonly isLead?: boolean;
}

const COMPARISON = { comparisonLabel: 'so với kỳ trước', emptyComparisonLabel: 'Chưa có kỳ trước để so sánh' };

const valueOf = ({ now, unit }: IFigure) => {
  if (now === null) return { value: '—' };
  if (unit === 'money') return { amountVnd: now };
  return { value: unit === 'percent' ? percentText(now) : now.toLocaleString('vi-VN') };
};

export const Figures = ({ figures }: { readonly figures: readonly IFigure[] }) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {figures.map((figure) => (
      <StatCard
        key={figure.label}
        label={figure.label}
        {...valueOf(figure)}
        {...(figure.before !== undefined && { ...COMPARISON, changePercent: changePercent(figure.now, figure.before) })}
        isLowerBetter={figure.isLowerBetter ?? false}
        tone={figure.isLead ? 'lead' : 'default'}
        detail={figure.detail}
        className="p-4"
      />
    ))}
  </div>
);

const INSIGHT_EDGES: Readonly<Record<IInsight['tone'], string>> = {
  good: 'border-l-success dark:border-l-success',
  warning: 'border-l-warning dark:border-l-warning',
  info: 'border-l-navy-300 dark:border-l-navy-300',
};

export const Insights = ({ label, insights }: { readonly label: string; readonly insights: readonly IInsight[] }) =>
  insights.length > 0 ? (
    <ul aria-label={label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {insights.map(({ tone, title, text }) => (
        <li
          key={title}
          className={cn(
            'rounded-card border border-l-4 border-ivory-line bg-surface px-4 py-3 text-sm dark:border-strokedark dark:bg-boxdark',
            INSIGHT_EDGES[tone],
          )}
        >
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-xs text-muted dark:text-bodydark">{text}</p>
        </li>
      ))}
    </ul>
  ) : null;

interface ISliceListProps {
  readonly title: string;
  readonly description?: string | undefined;
  readonly slices: readonly Slice[];
  readonly unit: string;
  readonly hasAmounts?: boolean;
  /** The bars and the shares count the money instead of the pieces. */
  readonly isByAmount?: boolean;
}

/** Each group with its share of all, drawn as a bar. */
export const SliceList = ({
  title,
  description,
  slices,
  unit,
  hasAmounts = true,
  isByAmount = false,
}: ISliceListProps) => {
  const sizeOf = ({ count, amountVnd }: Slice) => Math.max(0, isByAmount ? amountVnd : count);
  const total = slices.reduce((sum, slice) => sum + sizeOf(slice), 0);
  const largest = Math.max(1, ...slices.map(sizeOf));
  return (
    <FormPageSection title={title} description={description} className="p-4 sm:p-5">
      {slices.length === 0 ? <p className="text-sm">Chưa có số liệu trong kỳ.</p> : null}
      <ul className="space-y-2.5 text-sm">
        {slices.map((slice) => (
          <li key={slice.label} className="space-y-1">
            <div className="flex justify-between gap-4">
              <span className="min-w-0 wrap-anywhere">{slice.label}</span>
              <span className="shrink-0 text-right tabular-nums">
                {countText(slice.count)} {unit} ({percentText(shareOf(sizeOf(slice), total))})
                {hasAmounts ? (
                  <>
                    {' '}
                    · <Money amountVnd={slice.amountVnd} size="sm" />
                  </>
                ) : null}
              </span>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-full bg-fill dark:bg-boxdark-2">
              <div
                className="h-full rounded-full bg-brand dark:bg-brand-glow"
                style={{ width: `${(sizeOf(slice) / largest) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};

export interface IFigureColumn<Row> {
  readonly header: string;
  readonly render: (row: Row) => ReactNode;
  readonly isText?: boolean;
}

interface IFigureTableProps<Row> {
  readonly title: string;
  readonly description?: string | undefined;
  readonly emptyText: string;
  readonly rows: readonly Row[];
  readonly rowKey: (row: Row) => string | number;
  /** The first one names the row. */
  readonly columns: readonly [IFigureColumn<Row>, ...IFigureColumn<Row>[]];
}

/** A short table inside a report: nothing to sort, hide or turn over. */
export const FigureTable = <Row,>({
  title,
  description,
  emptyText,
  rows,
  rowKey,
  columns: [name, ...columns],
}: IFigureTableProps<Row>) => (
  <FormPageSection title={title} description={description} className="p-4 sm:p-5">
    {rows.length === 0 ? (
      <p className="text-sm">{emptyText}</p>
    ) : (
      <div
        role="region"
        aria-label={title}
        tabIndex={0}
        className="relative max-h-112 overflow-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <table className="w-full text-sm tabular-nums">
          <thead className="sticky top-0 bg-surface text-xs text-muted dark:bg-boxdark dark:text-bodydark">
            <tr>
              <th scope="col" className="py-2 pr-3 text-left font-medium">
                {name.header}
              </th>
              {columns.map(({ header, isText }) => (
                <th
                  key={header}
                  scope="col"
                  className={cn('py-2 pl-3 font-medium whitespace-nowrap', isText ? 'text-left' : 'text-right')}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-t border-ivory-line dark:border-strokedark">
                <th scope="row" className="min-w-44 py-2 pr-3 text-left font-medium wrap-anywhere">
                  {name.render(row)}
                </th>
                {columns.map(({ header, render, isText }) => (
                  <td
                    key={header}
                    className={cn('py-2 pl-3', isText ? 'min-w-40 text-left' : 'text-right whitespace-nowrap')}
                  >
                    {render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </FormPageSection>
);

export const productColumn: IFigureColumn<RankedProduct> = {
  header: 'Mô hình',
  render: ({ productId, name }) => (
    <Link to={`/products/${productId}`} className="hover:underline">
      {name}
    </Link>
  ),
};

interface IPerson {
  readonly userId: number;
  readonly name: string;
}
export const PersonLink = ({ person: { userId, name } }: { readonly person: IPerson }) => (
  <Link to={`/customers/${userId}`} className="hover:underline">
    {name}
  </Link>
);

interface IRankingProps<Item> {
  readonly title: string;
  readonly description?: string;
  readonly emptyText: string;
  readonly items: readonly Item[];
  readonly itemKey: (item: Item) => string | number;
  readonly nameOf: (item: Item) => ReactNode;
  readonly detailOf: (item: Item) => ReactNode;
  readonly footer?: ReactNode;
}

export const Ranking = <Item,>({
  title,
  description,
  emptyText,
  items,
  itemKey,
  nameOf,
  detailOf,
  footer,
}: IRankingProps<Item>) => (
  <FormPageSection title={title} description={description} className="p-4 sm:p-5">
    {items.length === 0 ? <p className="text-sm">{emptyText}</p> : null}
    <ol className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
      {items.map((item, index) => (
        <li key={itemKey(item)} className="flex gap-3 py-1.5">
          <span className="w-5 shrink-0 text-right text-muted tabular-nums dark:text-bodydark">{index + 1}</span>
          <span className="min-w-0 flex-1 wrap-anywhere">{nameOf(item)}</span>
          <span className="shrink-0 text-right tabular-nums">{detailOf(item)}</span>
        </li>
      ))}
    </ol>
    {footer}
  </FormPageSection>
);
