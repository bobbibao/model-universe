import { Button, DetailPage, FormPageSection, Icon, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { dayText, gapsOf } from '../../reports/utils/report';
import { AllocateForm } from '../components/allocate-form';
import { AllocationSection } from '../components/allocation-section';
import { CloseWeekForm } from '../components/close-week-form';
import { WeekHistory } from '../components/week-history';
import { type ProfitWeekDetail, stateOf } from '../utils/capital';
import { loadWeek } from '../utils/capital-query';

export const loader = ({ params }: LoaderFunctionArgs) => loadWeek(params.weekStart ?? '');

const BookedSection = ({ week: { report, weekStart, weekEnd, result } }: { readonly week: ProfitWeekDetail }) => {
  const gaps = gapsOf(report);
  const rows = [
    { label: 'Doanh thu thuần', amountVnd: report.netRevenueVnd },
    { label: 'Giá vốn hàng đã giao', amountVnd: report.cogsVnd === null ? null : -report.cogsVnd },
    { label: 'Chi phí của tuần', amountVnd: -report.expenseVnd },
    { label: 'Lợi nhuận theo sổ', amountVnd: report.profitVnd },
  ];
  return (
    <FormPageSection title="Sổ sách hiện nay" description={`${report.orders} đơn đã giao trong tuần`}>
      <dl className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {rows.map(({ label, amountVnd }) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt>{label}</dt>
            <dd>{amountVnd === null ? 'Chưa đủ dữ liệu' : <Money amountVnd={amountVnd} size="sm" />}</dd>
          </div>
        ))}
      </dl>
      {gaps.length > 0 ? (
        <Alert tone="warning">
          Còn điểm cần đối chiếu: {gaps.join(' · ')}.{' '}
          <Link to={`/finance?tab=orders&from=${weekStart}&to=${weekEnd}`} className="underline">
            Đối soát đơn hàng
          </Link>
        </Alert>
      ) : null}
      {result?.source === 'REPORT' && report.profitVnd !== null && report.profitVnd !== result.netProfitVnd ? (
        <Alert tone="warning">Sổ sách đã thay đổi sau khi chốt. Hãy xem lại và chốt lại nếu cần.</Alert>
      ) : null}
    </FormPageSection>
  );
};

export const Page = () => {
  const week = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { weekStart, weekEnd, isFinished, result, allocation, eligibleVnd } = week;
  const { look, label } = stateOf(week);
  return (
    <DetailPage
      key={weekStart}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to={`/finance/capital?tab=weeks&from=${weekStart}&to=${weekEnd}`}>
            <Icon name="chevron-left" size={16} />
            Chia lợi nhuận tuần
          </Link>
        </Button>
      }
      title={`Tuần ${dayText(weekStart)} đến ${dayText(weekEnd)}`}
      status={<StatusBadge status={look} label={label} />}
      aside={<BookedSection week={week} />}
      asideAriaLabel="Sổ sách của tuần"
    >
      {result ? (
        <FormPageSection title="Lợi nhuận đã chốt" description={result.note}>
          <Money amountVnd={result.netProfitVnd} size="xl" />
        </FormPageSection>
      ) : null}
      {!isFinished ? <Alert tone="info">Tuần chưa kết thúc. Bạn chốt được từ thứ Hai tuần sau.</Alert> : null}
      {allocation ? <AllocationSection allocation={allocation} onSaved={revalidate} /> : null}
      {result && !allocation ? (
        <FormPageSection title="Chia lợi nhuận">
          {eligibleVnd ? (
            <AllocateForm
              weekStart={weekStart}
              eligibleVnd={eligibleVnd}
              netProfitVnd={result.netProfitVnd}
              onSaved={revalidate}
            />
          ) : (
            <p className="text-sm">Tuần này không có lợi nhuận để chia sau khi bù lỗ.</p>
          )}
        </FormPageSection>
      ) : null}
      {isFinished && !allocation ? (
        <FormPageSection title={result ? 'Chốt lại' : 'Chốt lợi nhuận'}>
          <CloseWeekForm key={result?.version ?? 0} week={week} onSaved={revalidate} />
        </FormPageSection>
      ) : null}
      <WeekHistory week={week} />
    </DetailPage>
  );
};
