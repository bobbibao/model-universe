import { FormPageSection, Money } from '@mu/ui';
import { Link } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { type BusinessReport, gapsOf, stepsToProfit } from '../utils/report';

export const ProfitStatement = ({ report }: { readonly report: BusinessReport }) => {
  const { current, from, to } = report;
  const gaps = gapsOf(current);
  const rows = stepsToProfit(current);
  return (
    <FormPageSection
      title="Từ hàng bán đến lợi nhuận"
      description={`${current.orders} đơn đã giao · ${current.refundedOrders} đơn có hoàn tiền`}
      className="p-4 sm:p-5"
    >
      <dl className="text-sm tabular-nums">
        {rows.map(({ label, amountVnd, isTotal }, index) => {
          const isProfit = index === rows.length - 1;
          const tone = amountVnd !== null && amountVnd < 0 ? 'danger' : 'success';
          return (
            <div
              key={label}
              className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 ${isTotal ? 'mt-1 border-t border-ivory-line py-2.5 font-semibold dark:border-strokedark' : 'py-1.5 text-muted dark:text-bodydark'}`}
            >
              <dt>{label}</dt>
              <dd className="ml-auto">
                {amountVnd === null ? (
                  <span className="text-xs">{isTotal && !isProfit ? '—' : 'Chưa đủ dữ liệu'}</span>
                ) : (
                  <Money amountVnd={amountVnd} size={isProfit ? 'lg' : 'md'} tone={isProfit ? tone : 'default'} />
                )}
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
      <p className="text-xs leading-relaxed text-muted dark:text-bodydark">
        Ghi doanh thu theo ngày giao. Tiền hoàn và chi phí tính vào ngày phát sinh. Giá vốn giảm khi hàng trả đã nhập
        lại kho. Lợi nhuận chưa trừ thuế thu nhập.
      </p>
    </FormPageSection>
  );
};
