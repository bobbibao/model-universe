import { CountUp, formatVnd } from '@mu/ui';
import type { ReactNode } from 'react';
import { Bar } from './bar';

interface IMoneyLeadProps {
  /** The name of the card, for screen readers. */
  readonly name: string;
  readonly label: string;
  /** `null` while nobody has set it. */
  readonly amountVnd: number | null;
  readonly emptyText?: string;
  /** How much of it is reached, from 0 to 100, as a bar. */
  readonly sharePercent?: number | undefined;
  readonly parts?: readonly { readonly label: string; readonly value: ReactNode }[];
  readonly note?: ReactNode;
}

/** The one amount a record turns on, on the dark card at the top of the side column. */
export const MoneyLead = ({
  name,
  label,
  amountVnd,
  emptyText = 'Chưa có',
  sharePercent,
  parts = [],
  note,
}: IMoneyLeadProps) => (
  <section aria-label={name} className="@container rounded-mist bg-night p-5 text-night-ink sm:p-6">
    <p className="text-sm font-medium text-night-muted">{label}</p>
    <p className="mt-2 text-[clamp(1.625rem,11cqw,2.25rem)] leading-none font-semibold tracking-[-0.04em] tabular-nums">
      {amountVnd === null ? (
        emptyText
      ) : (
        <CountUp value={amountVnd}>{(shown) => <span className="whitespace-nowrap">{formatVnd(shown)}</span>}</CountUp>
      )}
    </p>
    {sharePercent === undefined ? null : (
      <span aria-hidden="true" className="mt-5 block h-2 overflow-hidden rounded-full bg-night-line">
        <Bar percent={sharePercent} delayMs={350} className="bg-mist-sky" />
      </span>
    )}
    {parts.length > 0 ? (
      <div className="mt-4 flex flex-wrap justify-between gap-x-6 gap-y-1.5 text-sm text-night-muted">
        {parts.map(({ label: part, value }) => (
          <span key={part}>
            {part} <strong className="font-semibold text-night-ink tabular-nums">{value}</strong>
          </span>
        ))}
      </div>
    ) : null}
    {note ? <p className="mt-3 text-sm text-night-muted">{note}</p> : null}
  </section>
);
