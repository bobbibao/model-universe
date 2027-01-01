import {
  Arrive,
  arrivingRow,
  cn,
  CountUp,
  FormPageSection,
  formatVnd,
  Icon,
  type IconName,
  Money,
  StatCard,
} from '@mu/ui';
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
  <section className="space-y-4">
    <h2 className="flex flex-wrap items-baseline gap-x-2.5 pt-2 text-xl font-semibold tracking-tight">
      {title}
      {note ? <span className="text-sm font-normal tracking-normal text-mist-muted">{note}</span> : null}
    </h2>
    {children}
  </section>
);

interface IPairProps {
  readonly children: readonly [ReactNode, ReactNode];
  readonly isWideFirst?: boolean;
}

const Nothing = ({ children }: { readonly children: string }) => (
  <p className="flex min-h-20 grow items-center justify-center rounded-2xl bg-mist/80 px-4 text-center text-sm text-mist-muted">
    {children}
  </p>
);

/** Two cards beside each other where there is room, as high as each other, each from its own side. */
export const Pair = ({ children: [first, second], isWideFirst = false }: IPairProps) => (
  <div
    className={cn(
      'grid grid-cols-1 gap-4',
      isWideFirst ? 'xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : 'xl:grid-cols-2',
    )}
  >
    <Arrive from="left" className="grid min-w-0">
      {first}
    </Arrive>
    <Arrive from="right" order={1} className="grid min-w-0">
      {second}
    </Arrive>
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

const figureCard = (figure: IFigure) => (
  <StatCard
    label={figure.label}
    {...valueOf(figure)}
    {...(figure.before !== undefined && { ...COMPARISON, changePercent: changePercent(figure.now, figure.before) })}
    isLowerBetter={figure.isLowerBetter ?? false}
    tone={figure.isLead ? 'lead' : 'default'}
    detail={figure.detail}
    className="h-full rounded-mist p-5"
  />
);

export const Figures = ({ figures }: { readonly figures: readonly IFigure[] }) => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
    {figures.map((figure, index) => (
      <Arrive key={figure.label} from="above" order={index} className="min-w-0">
        {figureCard(figure)}
      </Arrive>
    ))}
  </div>
);

interface ILeadFiguresProps {
  /** The one everything else is read against, on the dark card. */
  readonly lead: IFigure;
  /** What belongs to it, inside the same card. */
  readonly parts: readonly { readonly label: string; readonly value: string; readonly detail: string }[];
  /** Six of them fill the room beside the dark card. */
  readonly others: readonly IFigure[];
}

export const LeadFigures = ({ lead, parts, others }: ILeadFiguresProps) => {
  const change = changePercent(lead.now, lead.before ?? null);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <Arrive from="left" className="@container min-w-0">
        <article className="flex h-full flex-col justify-between gap-6 rounded-mist bg-night p-6 text-night-ink">
          <div>
            <p className="text-sm font-medium text-night-muted">{lead.label}</p>
            <p className="mt-2 text-[clamp(1.75rem,11cqw,3rem)] leading-none font-semibold tracking-[-0.04em] tabular-nums">
              <CountUp value={lead.now ?? 0}>{(shown) => formatVnd(shown)}</CountUp>
            </p>
            <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-night-muted">
              {change === null ? null : (
                <span
                  className={cn(
                    'animate-pop rounded-full px-2.5 py-0.5 text-xs font-semibold [animation-delay:700ms]',
                    change < 0 ? 'bg-rose-200 text-rose-950' : 'bg-emerald-200 text-emerald-950',
                  )}
                >
                  {change > 0 ? '+' : ''}
                  {percentText(Math.round(change * 10) / 10)}
                </span>
              )}
              {change === null ? COMPARISON.emptyComparisonLabel : COMPARISON.comparisonLabel}
            </p>
            {lead.detail ? <p className="mt-2 text-sm text-night-muted">{lead.detail}</p> : null}
          </div>
          <dl className="grid gap-2.5 @xs:grid-cols-3">
            {parts.map(({ label, value, detail }, index) => (
              <div
                key={label}
                style={arrivingRow(index).style}
                className={cn('min-w-0 rounded-2xl bg-night-raised px-3.5 py-3', arrivingRow(index).className)}
              >
                <dt className="text-xs text-night-muted">{label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
                <dd className="mt-0.5 text-xs text-night-muted">{detail}</dd>
              </div>
            ))}
          </dl>
        </article>
      </Arrive>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {others.map((figure, index) => (
          <Arrive key={figure.label} from={index < 3 ? 'above' : 'right'} order={index + 1} className="min-w-0">
            {figureCard(figure)}
          </Arrive>
        ))}
      </div>
    </div>
  );
};

const INSIGHT_LOOKS: Readonly<Record<IInsight['tone'], { readonly iconName: IconName; readonly className: string }>> = {
  good: { iconName: 'trend', className: 'bg-mist-good text-mist-good-ink' },
  warning: {
    iconName: 'alert',
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  },
  info: { iconName: 'spark', className: 'bg-mist-deep text-mist-ink' },
};

interface IInsightsProps {
  readonly title: string;
  readonly description?: string;
  readonly insights: readonly IInsight[];
  /** Beside each other, for a card as wide as the page. */
  readonly isWide?: boolean;
}

export const Insights = ({ title, description, insights, isWide = false }: IInsightsProps) => (
  <FormPageSection look="mist" title={title} description={description}>
    {insights.length === 0 ? <Nothing>Chưa có gì cần chú ý trong kỳ.</Nothing> : null}
    <ul
      aria-label={title}
      className={cn('grow empty:hidden', isWide ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4' : 'flex flex-col gap-2.5')}
    >
      {insights.map(({ tone, title: name, text }, index) => (
        <li
          key={name}
          style={arrivingRow(index).style}
          className={cn(
            'relative flex min-w-0 grow flex-col justify-center rounded-2xl bg-mist/80 py-3 pr-4 pl-16 text-sm',
            arrivingRow(index).className,
          )}
        >
          <p className="font-semibold wrap-anywhere">{name}</p>
          <p className="mt-0.5 text-mist-muted wrap-anywhere">{text}</p>
          <span
            aria-hidden="true"
            className={cn(
              'absolute inset-y-0 left-3.5 my-auto flex size-9 items-center justify-center rounded-full',
              INSIGHT_LOOKS[tone].className,
            )}
          >
            <Icon name={INSIGHT_LOOKS[tone].iconName} size={18} />
          </span>
        </li>
      ))}
    </ul>
  </FormPageSection>
);

interface IBar {
  readonly label: string;
  readonly hint?: string;
  /** Its length, out of 100. */
  readonly length: number;
  readonly value: ReactNode;
  readonly note?: ReactNode;
  readonly isLead?: boolean;
}

/** One line for each: what it is, how much of the longest, and how much in figures. A bar goes on from its last length. */
export const BarRows = ({ bars }: { readonly bars: readonly IBar[] }) => (
  <ul className="@container flex grow flex-col text-sm empty:hidden">
    {bars.map(({ label, hint, length, value, note, isLead = false }, index) => (
      <li
        key={label}
        style={arrivingRow(index).style}
        className={cn(
          'grid max-h-24 grow grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-2 @md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(7rem,auto)]',
          arrivingRow(index).className,
        )}
      >
        <span className="min-w-0 font-medium wrap-anywhere">
          {label}
          {hint ? <span className="block text-xs font-normal text-mist-muted">{hint}</span> : null}
        </span>
        <span className="text-right font-semibold whitespace-nowrap tabular-nums @md:order-last">
          {value}
          {note ? <span className="block text-xs font-normal text-mist-muted">{note}</span> : null}
        </span>
        <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-mist-line/70 max-@md:col-span-2">
          <span
            className={cn(
              'block h-full origin-left animate-grow-x rounded-full transition-[width] duration-700 ease-mu [animation-play-state:paused] group-data-[seen=true]/arrive:[animation-play-state:running]',
              isLead ? 'bg-lead' : 'bg-mist-sky',
            )}
            style={{ width: `${Math.min(100, Math.max(0, length))}%`, animationDelay: `${420 + index * 75}ms` }}
          />
        </span>
      </li>
    ))}
  </ul>
);

interface ISliceListProps {
  readonly title: string;
  readonly description?: string | undefined;
  readonly slices: readonly Slice[];
  readonly unit: string;
  readonly hasAmounts?: boolean;
  /** The bars and the shares count the money instead of the pieces. */
  readonly isByAmount?: boolean;
  readonly footer?: ReactNode;
}

/** Each group with its share of all, drawn as a bar. */
export const SliceList = ({
  title,
  description,
  slices,
  unit,
  hasAmounts = true,
  isByAmount = false,
  footer,
}: ISliceListProps) => {
  const sizeOf = ({ count, amountVnd }: Slice) => Math.max(0, isByAmount ? amountVnd : count);
  const total = slices.reduce((sum, slice) => sum + sizeOf(slice), 0);
  const largest = Math.max(1, ...slices.map(sizeOf));
  return (
    <FormPageSection look="mist" title={title} description={description}>
      {slices.length === 0 ? <Nothing>Chưa có số liệu trong kỳ.</Nothing> : null}
      <BarRows
        bars={slices.map((slice) => {
          const pieces = `${countText(slice.count)} ${unit}`;
          const share = percentText(shareOf(sizeOf(slice), total));
          const amount = <Money amountVnd={slice.amountVnd} size="sm" className="text-current dark:text-current" />;
          const isLead = sizeOf(slice) === largest;
          const size = { label: slice.label, length: (sizeOf(slice) / largest) * 100, isLead };
          if (!hasAmounts) return { ...size, value: pieces, note: share };
          return isByAmount
            ? { ...size, value: amount, note: `${share} · ${pieces}` }
            : {
                ...{ ...size, value: pieces },
                note: (
                  <>
                    {share} · {amount}
                  </>
                ),
              };
        })}
      />
      {footer}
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
  <FormPageSection look="mist" title={title} description={description} className="min-w-0">
    {rows.length === 0 ? (
      <Nothing>{emptyText}</Nothing>
    ) : (
      <div
        role="region"
        aria-label={title}
        tabIndex={0}
        className="relative -mx-2 max-h-112 overflow-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <table className="w-full text-sm tabular-nums">
          <thead className="sticky top-0 z-10 bg-mist-card text-xs text-mist-muted">
            <tr>
              <th scope="col" className="px-2 py-2 text-left font-medium">
                {name.header}
              </th>
              {columns.map(({ header, isText }) => (
                <th
                  key={header}
                  scope="col"
                  className={cn('px-2 py-2 font-medium whitespace-nowrap', isText ? 'text-left' : 'text-right')}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                className="border-t border-mist-line transition-colors duration-200 hover:bg-mist/70"
              >
                <th scope="row" className="min-w-44 px-2 py-3 text-left font-medium wrap-anywhere">
                  {name.render(row)}
                </th>
                {columns.map(({ header, render, isText }) => (
                  <td
                    key={header}
                    className={cn('px-2 py-3', isText ? 'min-w-40 text-left' : 'text-right whitespace-nowrap')}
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
  <FormPageSection look="mist" title={title} description={description}>
    {items.length === 0 ? <Nothing>{emptyText}</Nothing> : null}
    <ol className="flex grow flex-col divide-y divide-mist-line text-sm empty:hidden">
      {items.map((item, index) => (
        <li
          key={itemKey(item)}
          style={arrivingRow(index).style}
          className={cn('flex max-h-24 grow items-center gap-3.5 py-2.5', arrivingRow(index).className)}
        >
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
              index === 0 ? 'bg-lead text-mist' : 'bg-mist-deep text-mist-ink',
            )}
          >
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 font-medium wrap-anywhere">{nameOf(item)}</span>
          <span className="shrink-0 text-right whitespace-nowrap text-mist-muted tabular-nums">{detailOf(item)}</span>
        </li>
      ))}
    </ol>
    {footer}
  </FormPageSection>
);
