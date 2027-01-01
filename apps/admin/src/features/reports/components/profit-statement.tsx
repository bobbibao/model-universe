import { cn, FormPageSection, Money } from '@mu/ui';
import { Link } from 'react-router';
import { Figure } from './figure';
import { Alert } from '../../../components/feedback/alert';
import { type BusinessReport, gapsOf, stepsToProfit } from '../utils/report';

const paperRowOf = (isTotal = false): string =>
  isTotal
    ? 'mt-1 border-t border-ivory-line py-2.5 font-semibold dark:border-strokedark'
    : 'py-1.5 text-muted dark:text-bodydark';

/** The last row, the answer of the whole list, lies on a ground of its own. */
const mistRowOf = (isTotal = false, isProfit = false): string => {
  if (isProfit) return '-mx-3 mt-1 rounded-xl bg-mist-deep px-3 py-2.5 font-semibold text-mist-ink';
  const line = 'border-mist-line py-2.5 not-first:border-t';
  return isTotal ? `${line} font-semibold text-mist-ink` : `${line} text-mist-muted`;
};

interface IProfitStatementProps {
  readonly report: BusinessReport;
  /** `mist` on the pages in the new look. */
  readonly look?: 'paper' | 'mist';
}

export const ProfitStatement = ({ report, look = 'paper' }: IProfitStatementProps) => {
  const isMist = look === 'mist';
  const { current, from, to } = report;
  const gaps = gapsOf(current);
  const rows = stepsToProfit(current);
  return (
    <FormPageSection
      title="Từ hàng bán đến lợi nhuận"
      description={`${current.orders} đơn đã giao · ${current.refundedOrders} đơn có hoàn tiền`}
      look={look}
      className={isMist ? undefined : 'p-4 sm:p-5'}
    >
      <dl className={cn('text-sm tabular-nums', isMist && 'flex grow flex-col justify-between')}>
        {rows.map(({ label, amountVnd, isTotal }, index) => {
          const isProfit = index === rows.length - 1;
          const tone = amountVnd !== null && amountVnd < 0 ? 'danger' : 'success';
          return (
            <div
              key={label}
              className={cn(
                'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1',
                isMist ? mistRowOf(isTotal, isProfit) : paperRowOf(isTotal),
              )}
            >
              <dt>{label}</dt>
              <dd className="ml-auto">
                <Figure skeletonClassName="ml-auto w-full">
                  {amountVnd === null ? (
                    <span className="text-xs">{isTotal && !isProfit ? '—' : 'Chưa đủ dữ liệu'}</span>
                  ) : (
                    <Money
                      amountVnd={amountVnd}
                      size={isProfit ? 'lg' : 'md'}
                      tone={isProfit ? tone : 'default'}
                      className={
                        isMist && !(isProfit && tone === 'danger') ? 'text-current dark:text-current' : undefined
                      }
                    />
                  )}
                </Figure>
              </dd>
            </div>
          );
        })}
      </dl>
      {gaps.length > 0 ? (
        <Alert tone="warning">
          Cần đối chiếu {gaps.join(' · ')}.{' '}
          <Link to={`/finance?tab=orders&from=${from}&to=${to}`} className="underline">
            Đối soát đơn hàng
          </Link>
        </Alert>
      ) : null}
      <p className={cn('text-xs leading-relaxed', isMist ? 'text-mist-muted' : 'text-muted dark:text-bodydark')}>
        Ghi doanh thu theo ngày giao. Tiền hoàn và chi phí tính vào ngày phát sinh. Giá vốn giảm khi hàng trả đã nhập
        lại kho. Lợi nhuận chưa trừ thuế thu nhập.
      </p>
    </FormPageSection>
  );
};
