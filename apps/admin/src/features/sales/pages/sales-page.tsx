import { Button, ListPage, StatCard } from '@mu/ui';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { loadSales, stateOf } from '../utils/sale';
import { SaleComposer } from '../components/sale-composer';
import { SaleList } from '../components/sale-list';
import { WeeklyRuleSection } from '../components/weekly-rule-section';

const OLD_DAYS = 60;

export const loader = () => loadSales();

export const Page = () => {
  const { campaigns, weeklyRule, shopUrl, candidates } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const activeOrUpcoming = campaigns.filter((campaign) => {
    const state = stateOf(campaign);
    return state === 'running' || state === 'upcoming';
  }).length;
  const agedCandidates = candidates.filter(({ ageDays }) => ageDays >= OLD_DAYS).length;
  const eligibleCandidates = candidates.filter(({ maximumPercent }) => maximumPercent > 0).length;

  return (
    <ListPage
      title="Sự kiện sale"
      subtitle="Lên lịch giảm giá cho hàng của cửa hàng, trong mức lợi nhuận cho phép."
      actions={
        <Button asChild variant="secondary" size="sm">
          <Link to="/marketing">Bài đăng Facebook</Link>
        </Button>
      }
      stats={
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="Đang chạy & sắp mở"
            value={activeOrUpcoming}
            detail={`Trên tổng ${campaigns.length} sự kiện`}
            className="p-3.5"
          />
          <StatCard
            label={`Tồn từ ${OLD_DAYS} ngày`}
            value={agedCandidates}
            detail="Ưu tiên xả hàng tồn lâu"
            className="p-3.5"
          />
          <StatCard
            label="Có thể giảm giá"
            value={eligibleCandidates}
            detail={`Trong ${candidates.length} mô hình còn hàng`}
            className="p-3.5"
          />
        </div>
      }
    >
      <div className="space-y-4">
        <SaleComposer candidates={candidates} onSaved={revalidate} />
        <WeeklyRuleSection key={JSON.stringify(weeklyRule)} rule={weeklyRule} onSaved={revalidate} />
        <SaleList campaigns={campaigns} shopUrl={shopUrl} onSaved={revalidate} />
      </div>
    </ListPage>
  );
};
