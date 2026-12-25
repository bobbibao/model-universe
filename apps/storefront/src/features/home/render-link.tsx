import type { IBannerLinkRenderProps } from '@mu/ui';
import { Link } from '@/i18n/navigation';

export const renderShelfLink = ({ href, className, title, children }: IBannerLinkRenderProps) => (
  <Link href={href} className={className} title={title}>
    {children}
  </Link>
);
