'use client';

import { useTranslations } from 'next-intl';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link } from '@/i18n/navigation';
import { useRestocks } from './saved-products.island';

export interface IRestockButtonIslandProps {
  readonly productId: number;
  /** Where a visitor comes back to after signing in. */
  readonly returnTo: string;
  readonly className?: string;
  /** On a card a phone shows a shorter text; the full one stays the name of the button. */
  readonly hasShortLabel?: boolean;
}

/** Asks the shop to tell when a sold-out product is back. */
export const RestockButtonIsland = ({
  productId,
  returnTo,
  className = 'mu-button',
  hasShortLabel = false,
}: IRestockButtonIslandProps) => {
  const t = useTranslations('customerTools');
  const { status } = useSession();
  const { isWaiting, isBusy, toggle } = useRestocks();
  const isActive = isWaiting(productId);
  const label = t(isActive ? 'stopAlert' : 'startAlert');

  const content = (
    <>
      <span className="restock-alert-icon" aria-hidden="true">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill={isActive ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </span>
      <span className="restock-alert-label">{label}</span>
      {hasShortLabel ? (
        <span className="restock-alert-short" aria-hidden="true">
          {t(isActive ? 'stopAlertShort' : 'startAlertShort')}
        </span>
      ) : null}
    </>
  );

  return (
    <div className="restock-action">
      {status === 'signed-in' ? (
        <button
          type="button"
          className={className}
          disabled={isBusy(productId)}
          aria-pressed={isActive}
          aria-label={hasShortLabel ? label : undefined}
          onClick={() => void toggle(productId)}
        >
          {content}
        </button>
      ) : (
        <Link
          className={className}
          href={`/auth/signin?redirect=${encodeURIComponent(returnTo)}`}
          title={label}
          aria-label={hasShortLabel ? label : undefined}
        >
          {content}
        </Link>
      )}
      {isActive ? (
        <p role="status" className="mu-note">
          {t('alertActive')}
        </p>
      ) : null}
    </div>
  );
};
