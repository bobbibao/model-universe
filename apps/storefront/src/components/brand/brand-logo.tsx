import { Link } from '@/i18n/navigation';
import { SITE_NAME } from '@/lib/shop/contact';
import '@/styles/components/brand-logo.css';

export interface IBrandLogoProps {
  readonly href?: string;
  readonly className?: string;
  readonly hasName?: boolean;
}

// The line-art ram-head mark (an alpha mask built by assets/brand/build_brand_assets.py) and the name as live text in
// Satoshi. Both take currentColor, so each place sets one colour (navy on light, white on dark) and the sizes with
// --brand-mark and --brand-word.
export const BrandLogo = ({ href = '/', className = '', hasName = true }: IBrandLogoProps) => {
  return (
    <Link href={href} aria-label={SITE_NAME} className={`brand-logo ${className}`}>
      <span className="brand-logo-mark" aria-hidden="true" />
      {hasName && (
        <span className="brand-logo-word" aria-hidden="true">
          {SITE_NAME}
        </span>
      )}
    </Link>
  );
};
