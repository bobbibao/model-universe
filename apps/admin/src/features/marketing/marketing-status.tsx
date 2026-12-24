import { Badge } from '@mu/ui';
import { type MarketingStatus, STATUSES } from './marketing';

export const MarketingStatusBadge = ({ status }: { readonly status: MarketingStatus }) => (
  <Badge tone={STATUSES[status].tone}>{STATUSES[status].label}</Badge>
);
