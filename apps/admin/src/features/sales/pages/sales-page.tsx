import { Button, ListPage } from '@mu/ui';
import { Link, useLoaderData, useRevalidator } from 'react-router';
import { loadSales } from '../utils/sale';
import { SaleComposer } from '../components/sale-composer';
import { SaleList } from '../components/sale-list';
import { WeeklyRuleSection } from '../components/weekly-rule-section';

export const loader = () => loadSales();

export const Page = () => {
  const { campaigns, weeklyRule, candidates } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  return (
    <ListPage
      title="Sự kiện sale"
      subtitle="Lên lịch giảm giá cho hàng của cửa hàng, trong mức lợi nhuận cho phép."
      actions={
        <Button asChild variant="secondary" size="sm">
          <Link to="/marketing">Bài đăng Facebook</Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <SaleComposer candidates={candidates} onSaved={revalidate} />
        <WeeklyRuleSection key={JSON.stringify(weeklyRule)} rule={weeklyRule} onSaved={revalidate} />
        <SaleList campaigns={campaigns} onSaved={revalidate} />
      </div>
    </ListPage>
  );
};
