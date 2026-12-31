import { StatusBadge } from '@mu/ui';
import { type ShownStatus, STATUSES } from '../utils/part';

export const PartStatusBadge = ({ status }: { readonly status: ShownStatus }) => {
  const { label, tone } = STATUSES[status];
  return <StatusBadge size="sm" status={tone} label={label} />;
};
