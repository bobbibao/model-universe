import type { ReactNode } from 'react';

export interface IAmountRow {
  readonly key: string;
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly tone?: 'total' | 'saving' | undefined;
}

const VALUE_CLASSES = {
  total: 'text-lg font-semibold text-navy-950',
  saving: 'font-semibold text-brand',
  plain: 'font-medium text-ink',
} as const;

/** The amounts of a bag, a payment or an order, one below the other. */
export const AmountList = ({ rows }: { readonly rows: readonly IAmountRow[] }) => (
  <dl className="space-y-2.5 text-sm">
    {rows.map(({ key, label, value, tone }) => (
      <div
        key={key}
        className={`flex items-baseline justify-between gap-4 ${tone === 'total' ? 'border-t border-ivory-line pt-3' : ''}`}
      >
        <dt className={tone === 'total' ? 'font-semibold text-navy-950' : 'text-ink-muted'}>{label}</dt>
        <dd className={`shrink-0 text-right tabular-nums ${VALUE_CLASSES[tone ?? 'plain']}`}>{value}</dd>
      </div>
    ))}
  </dl>
);
