'use client';

import { useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import { useCart } from '@/shared/client/providers/CartProvider';

// The header's bag button opens the cart page directly (no popover in between).
const CartDropdown = ({ buttonClassName }: { buttonClassName: string }) => {
  const t = useTranslations('nav');
  const { count } = useCart();

  return (
    <Link
      href="/cart"
      className={`${buttonClassName} relative`}
      aria-label={`${t('cart')} · ${t('bagCount', { count })}`}
    >
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
        />
      </svg>
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold text-brand-ink">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
};

export default CartDropdown;
