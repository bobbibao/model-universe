import { cn, formatDate, formatDateTime, Icon, type IconName } from '@mu/ui';
import type { ReactNode } from 'react';
import { agoText } from '../utils/open-alerts';
import { alertTextOf, factWidth } from '../utils/alert-text';

const DAY_MS = 86_400_000;

const dayTitle = (day: string): string => {
  const now = Date.now();
  if (day === formatDate(now)) return 'Hôm nay';
  return day === formatDate(now - DAY_MS) ? 'Hôm qua' : day;
};

interface INoticeListProps<TItem> {
  readonly items: readonly TItem[];
  readonly children: (item: TItem) => ReactNode;
}

/** One card for each day, its rows close together. */
export const NoticeList = <TItem extends { readonly createdAt: string }>({
  items,
  children,
}: INoticeListProps<TItem>) => {
  const days = new Set(items.map(({ createdAt }) => formatDate(createdAt)));
  return [...days].map((day) => (
    <section key={day} aria-label={dayTitle(day)} className="overflow-clip rounded-mist bg-mist-card text-mist-ink">
      <h2 className="border-b border-mist-line bg-mist-veil px-4 py-2 text-xs font-semibold text-mist-muted sm:px-5">
        {dayTitle(day)}
      </h2>
      <ul className="divide-y divide-mist-line">
        {items.filter(({ createdAt }) => formatDate(createdAt) === day).map(children)}
      </ul>
    </section>
  ));
};

interface INoticeRowProps {
  readonly iconName: IconName;
  readonly iconClassName: string;
  readonly title: string;
  readonly isNew?: boolean;
  /** Beside the title: its state, when the list does not say it already. */
  readonly badge?: ReactNode;
  readonly topic?: string | undefined;
  readonly createdAt: string;
  readonly content: string;
  readonly actions?: ReactNode;
  /** Where it was sent. */
  readonly children?: ReactNode;
}

/** What happened, its facts side by side, what to do at the end of the row, and who was told. */
export const NoticeRow = ({
  iconName,
  iconClassName,
  title,
  isNew = false,
  badge,
  topic,
  createdAt,
  content,
  actions,
  children,
}: INoticeRowProps) => {
  const { facts, points, notes } = alertTextOf(content);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-4 py-3.5 sm:px-5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-4">
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', iconClassName)}>
        <Icon name={iconName} size={18} />
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 self-center">
        <h3 className="min-w-0 text-[0.9375rem] leading-snug font-semibold wrap-anywhere">{title}</h3>
        {isNew ? (
          <span className="size-2 shrink-0 rounded-full bg-danger">
            <span className="sr-only">Mới</span>
          </span>
        ) : null}
        {badge}
        <p className="text-xs text-mist-muted tabular-nums">
          {topic ? `${topic} · ` : null}
          <time dateTime={createdAt} title={formatDateTime(createdAt)}>
            {agoText(createdAt)}
          </time>
        </p>
      </div>
      <div className="col-span-full mt-2 min-w-0 space-y-2 sm:col-span-1 sm:col-start-2 sm:mt-1.5">
        {facts.length > 0 ? (
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-4 gap-y-1.5">
            {facts.map((fact) => (
              <div key={`${fact.label}:${fact.value}`} className={cn('min-w-0', factWidth(fact))}>
                <dt className="text-xs text-mist-muted">{fact.label}</dt>
                <dd className="text-sm font-medium wrap-anywhere tabular-nums">
                  {fact.isLink ? (
                    <a
                      href={fact.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="-my-0.5 inline-block py-0.5 text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-mist-ink dark:text-brand-glow"
                    >
                      Xem hành trình
                    </a>
                  ) : (
                    fact.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {points.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {points.map((point) => (
              <li key={point} className="rounded-full bg-mist-fill px-2.5 py-1 text-xs font-medium">
                {point}
              </li>
            ))}
          </ul>
        ) : null}
        {notes.length > 0 ? (
          <p className="max-w-[90ch] text-sm wrap-anywhere whitespace-pre-line text-mist-muted">{notes.join('\n')}</p>
        ) : null}
        {children}
      </div>
      {actions ? (
        <div className="col-span-full mt-3 flex flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-2 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:max-w-80 lg:self-center lg:justify-self-end">
          {actions}
        </div>
      ) : null}
    </li>
  );
};
