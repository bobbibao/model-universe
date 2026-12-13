import AnalyticsWorkspace from '@/core/client/features/analytics/AnalyticsWorkspace';
import { privatePageMetadata } from '@/shared/seo';

export const metadata = privatePageMetadata('Thống kê & báo cáo');

export default function AnalyticsPage() {
  return <AnalyticsWorkspace />;
}
