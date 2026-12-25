import { type ServiceStatus, STATUS_TONES } from '../utils/service-status';

export interface IServiceStatusBadgeProps {
  readonly status: ServiceStatus;
  readonly label: string;
  readonly size?: 'sm' | 'md';
}

export const ServiceStatusBadge = ({ status, label, size = 'sm' }: IServiceStatusBadgeProps) => {
  const { bg, text, border, dot } = STATUS_TONES[status];
  return (
    <span
      className={`inline-flex items-center font-semibold rounded-full border shadow-2xs whitespace-nowrap transition-colors max-[640px]:max-w-full max-[640px]:whitespace-normal max-[640px]:text-left max-[640px]:leading-snug ${bg} ${text} ${border} ${size === 'md' ? 'px-3 py-1 text-xs gap-2' : 'px-2.5 py-0.5 text-[11px] gap-1.5'}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
