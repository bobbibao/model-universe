import type { ComponentPropsWithRef, ReactNode } from 'react';
import { Badge, type IBadgeProps } from '../../atoms/badge';
import { Icon, type IconName } from '../../atoms/icon';

export const STATUS_KEYS = [
  'processing',
  'pending',
  'awaiting_payment',
  'confirmed',
  'shipped',
  'shipping',
  'delivered',
  'paid',
  'settled',
  'underpaid',
  'cancelled',
  'returned',
  'refunded',
  'active',
  'paused',
  'draft',
  'info',
  'warning',
  'danger',
] as const;

export type StatusKey = (typeof STATUS_KEYS)[number];

export type StatusBadgeTone = NonNullable<IBadgeProps['tone']>;

export const STATUS_TONE_MAP: Record<StatusKey, StatusBadgeTone> = {
  processing: 'warning',
  pending: 'warning',
  awaiting_payment: 'warning',
  confirmed: 'info',
  shipped: 'info',
  shipping: 'info',
  delivered: 'success',
  paid: 'success',
  settled: 'success',
  underpaid: 'warning',
  cancelled: 'danger',
  returned: 'neutral',
  refunded: 'info',
  active: 'success',
  paused: 'neutral',
  draft: 'neutral',
  info: 'info',
  warning: 'warning',
  danger: 'danger',
};

// Maps legacy return and service workflow status codes to unified Badge tones.
const EXTRA_STATUS_TONE_MAP: Readonly<Record<string, StatusBadgeTone>> = {
  requested: 'warning',
  submitted: 'warning',
  need_more_evidence: 'warning',
  in_custody: 'warning',
  returning: 'warning',
  received: 'success',
  completed: 'success',
  repaid: 'success',
  rejected: 'danger',
  reinspection_requested: 'danger',
  due_grace: 'danger',
  overdue_review: 'danger',
  failed: 'danger',
  quoted: 'info',
  awaiting_item: 'info',
  inspecting: 'info',
  awaiting_acceptance: 'info',
  awaiting_payout: 'info',
  accepted: 'info',
  contract_confirmed: 'info',
  disposed: 'neutral',
  closed: 'neutral',
  expired: 'neutral',
};

const isStatusKey = (value: string): value is StatusKey => Object.prototype.hasOwnProperty.call(STATUS_TONE_MAP, value);

export const resolveStatusTone = (status: string): StatusBadgeTone => {
  const normalized = status
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (isStatusKey(normalized)) {
    return STATUS_TONE_MAP[normalized];
  }

  return EXTRA_STATUS_TONE_MAP[normalized] ?? 'neutral';
};

export interface IStatusBadgeProps extends Omit<ComponentPropsWithRef<'span'>, 'children'> {
  readonly status: StatusKey | (string & {});
  readonly label: ReactNode;
  readonly hasDot?: boolean | undefined;
  readonly iconName?: IconName | undefined;
  readonly size?: 'sm' | 'md' | undefined;
  readonly appearance?: 'soft' | 'solid' | 'outline' | undefined;
}

export const StatusBadge = ({
  status,
  label,
  hasDot = true,
  iconName,
  size = 'sm',
  appearance = 'soft',
  className,
  ...rest
}: IStatusBadgeProps) => {
  const tone = resolveStatusTone(status);
  const iconSize = size === 'md' ? 14 : 12;

  return (
    <Badge
      tone={tone}
      appearance={appearance}
      size={size}
      hasDot={hasDot}
      leadingIcon={iconName !== undefined ? <Icon name={iconName} size={iconSize} /> : undefined}
      data-status={status}
      data-tone={tone}
      className={className}
      {...rest}
    >
      {label}
    </Badge>
  );
};
