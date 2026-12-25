'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

export interface ISellerPagerProps {
  readonly sellerId: number;
  readonly page: number;
  readonly pageCount: number;
}

export const SellerPager = ({ sellerId, page, pageCount }: ISellerPagerProps) => {
  const t = useTranslations('common');
  const router = useRouter();
  const pageButton = (target: number, label: string, isDisabled: boolean) => (
    <button
      type="button"
      className="mu-button mu-button-secondary"
      disabled={isDisabled}
      onClick={() => {
        router.push(`/sellers/${String(sellerId)}${target > 1 ? `?page=${String(target)}` : ''}`, { scroll: false });
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="mt-6 flex gap-3">
      {pageButton(page - 1, t('previous'), page <= 1)}
      {pageButton(page + 1, t('next'), page >= pageCount)}
    </div>
  );
};
