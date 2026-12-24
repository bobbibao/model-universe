import { Link } from '@/i18n/navigation';
import { SITE_NAME } from '@/seo/metadata';

export interface IBrandWordmarkProps {
  readonly className?: string | undefined;
}

export const BrandWordmark = ({ className }: IBrandWordmarkProps) => (
  <Link
    href="/"
    className={`inline-flex min-h-11 items-center gap-2.5 rounded-control text-cream transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow ${className ?? ''}`}
    aria-label={SITE_NAME}
  >
    <span
      className="h-9 w-9 shrink-0 bg-gold [mask:url(/brand/logo-mark.png)_center/contain_no-repeat]"
      aria-hidden="true"
    />
    <span className="flex flex-col leading-none">
      <span className="font-wordmark text-sm font-semibold tracking-[0.14em] text-white uppercase">{SITE_NAME}</span>
      <span className="mt-1 text-[10px] tracking-[0.12em] text-navy-300 uppercase">Vũ Trụ Mô Hình</span>
    </span>
  </Link>
);
