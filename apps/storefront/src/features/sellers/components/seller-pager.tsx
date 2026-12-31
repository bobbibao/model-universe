'use client';

import { useTransition } from 'react';
import { StorePagination } from '@/components/layout/store-pagination';
import { useRouter } from '@/i18n/navigation';

export interface ISellerPagerProps {
  readonly sellerId: number;
  readonly page: number;
  readonly perPage: number;
  readonly total: number;
}

const scrollToTop = (): void => {
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: isStill ? 'auto' : 'smooth' });
};

export const SellerPager = ({ sellerId, page, perPage, total }: ISellerPagerProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <div aria-busy={isPending}>
      <StorePagination
        page={page}
        perPage={perPage}
        total={total}
        onPageChange={(target) => {
          startTransition(() => {
            router.push(`/sellers/${String(sellerId)}${target > 1 ? `?page=${String(target)}` : ''}`, {
              scroll: false,
            });
          });
          scrollToTop();
        }}
      />
    </div>
  );
};
