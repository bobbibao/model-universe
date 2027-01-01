import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useSession } from '@/features/session/components/session-provider';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { Link } from '@/i18n/navigation';
import { useRestocks } from './saved-products';

export interface IRestockButtonProps {
  readonly productId: number;
  /** Where a visitor comes back to after signing in. */
  readonly returnTo: string;
  readonly className?: string;
  /** On a card a phone shows a shorter text; the full one stays the name of the button. */
  readonly hasShortLabel?: boolean;
}

const BellIcon = ({ isFilled }: { readonly isFilled: boolean }) => (
  <span className="restock-alert-icon" aria-hidden="true">
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  </span>
);

/** Asks the shop to tell when a sold-out product is back. */
export const RestockButton = ({
  productId,
  returnTo,
  className = 'mu-button',
  hasShortLabel = false,
}: IRestockButtonProps) => {
  const t = useTranslations('customerTools');
  const tCommon = useTranslations('common');
  const refusalText = useRefusalText('saved.refusals');
  const problemId = useId();
  const { status, error: sessionError, refresh } = useSession();
  const {
    items,
    error: listError,
    errorText,
    isLoading: isListLoading,
    reload,
    isWaiting,
    isBusy,
    toggle,
  } = useRestocks();

  if (status === 'loading') {
    return (
      <div className="restock-action">
        <button type="button" className={className} disabled aria-busy="true">
          <BellIcon isFilled={false} />
          <span className="restock-alert-label">{tCommon('loading')}</span>
        </button>
      </div>
    );
  }

  if (status === 'failed') {
    const problem = refusalText(sessionError);
    return (
      <div className="restock-action">
        <button
          type="button"
          className={className}
          aria-describedby={problemId}
          title={problem}
          onClick={() => {
            void refresh();
          }}
        >
          <span className="restock-alert-label">{tCommon('retry')}</span>
        </button>
        <p id={problemId} role="alert" className="mu-note">
          {problem}
        </p>
      </div>
    );
  }

  if (status === 'signed-in' && items === undefined) {
    if (listError !== undefined) {
      const problem = errorText ?? t('restockLoadFailed');
      return (
        <div className="restock-action">
          <button
            type="button"
            className={className}
            disabled={isListLoading}
            aria-busy={isListLoading || undefined}
            aria-describedby={problemId}
            title={problem}
            onClick={() => {
              void reload();
            }}
          >
            <span className="restock-alert-label">{isListLoading ? tCommon('loading') : tCommon('retry')}</span>
          </button>
          <p id={problemId} role="alert" className="mu-note">
            {problem}
          </p>
        </div>
      );
    }

    return (
      <div className="restock-action">
        <button type="button" className={className} disabled aria-busy="true">
          <BellIcon isFilled={false} />
          <span className="restock-alert-label">{tCommon('loading')}</span>
        </button>
      </div>
    );
  }

  const isActive = status === 'signed-in' && isWaiting(productId);
  const label = t(isActive ? 'stopAlert' : 'startAlert');

  const content = (
    <>
      <BellIcon isFilled={isActive} />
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
