import { REFERRAL_ENTRY_DAYS, REFERRAL_LIMIT, REFERRAL_LIMIT_DAYS, REFERRAL_POINTS } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { ContactIcon } from '@/components/icons/contact-icon';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useCopy } from '@/hooks/use-copy';
import { Link } from '@/i18n/navigation';
import type { MyPromotions } from '../utils/promotions';

const CODE_MAX = 32;

/** The code to give away, and what it brought so far. */
const OwnCode = ({ referral: { code, friends, points } }: { readonly referral: MyPromotions['referral'] }) => {
  const t = useTranslations('promotions.referral');
  const locale = useLocale();
  const copy = useCopy();
  const linkOf = (): string => `${globalThis.location.origin}/${locale}/auth/signup?ref=${code}`;

  const share = (): void => {
    const url = linkOf();
    if ('share' in navigator)
      navigator
        .share({ title: 'Model Universe', text: t('shareText', { code, points: REFERRAL_POINTS.newcomer }), url })
        // Closed without choosing anybody.
        .catch(() => undefined);
    else copy(url, t('linkCopied'), t('copyFailed'));
  };

  return (
    <>
      <div className="referral-actions">
        <div className="referral-code">
          <small>{t('yourCode')}</small>
          <strong translate="no">{code}</strong>
          <button
            type="button"
            aria-label={t('copy')}
            title={t('copy')}
            onClick={() => {
              copy(code, t('copied'), t('copyFailed'));
            }}
          >
            <ContactIcon name="copy" size={18} />
          </button>
        </div>
        <button type="button" className="referral-button" onClick={share}>
          <PromoIcon name="share" size={18} />
          {t('share')}
        </button>
      </div>
      {friends > 0 ? <p className="referral-brought">{t('brought', { friends, points })}</p> : null}
    </>
  );
};

export interface IReferralCardProps {
  /** `undefined` for a guest or while personal promotions have not loaded yet. */
  readonly referral: MyPromotions['referral'] | undefined;
  readonly isLoading?: boolean;
  readonly loadError?: string | undefined;
  readonly isBusy: boolean;
  readonly onEnter: (code: string) => void;
  readonly onRetry?: () => void;
}

/** A member brings friends with a code; both get points. */
export const ReferralCard = ({
  referral,
  isLoading = false,
  loadError,
  isBusy,
  onEnter,
  onRetry,
}: IReferralCardProps) => {
  const t = useTranslations('promotions.referral');
  const tCommon = useTranslations('common');
  const [typed, setTyped] = useState('');

  const enter = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (typed.trim() !== '') onEnter(typed.trim());
  };

  const action = () => {
    if (referral) return <OwnCode referral={referral} />;
    if (loadError !== undefined) {
      return (
        <>
          <p className="referral-brought">{loadError}</p>
          {onRetry ? (
            <div className="referral-actions">
              <button type="button" className="referral-button" onClick={onRetry}>
                {tCommon('retry')}
              </button>
            </div>
          ) : null}
        </>
      );
    }
    if (isLoading) {
      return (
        <p className="referral-brought" role="status">
          {tCommon('loading')}
        </p>
      );
    }
    return (
      <div className="referral-actions">
        <Link href="/auth/signin?redirect=/uu-dai" className="referral-button">
          {t('signIn')}
        </Link>
      </div>
    );
  };

  return (
    <section id="referral" className="promo-section">
      <div className="referral-card">
        <span className="referral-art" aria-hidden="true" />
        <h2>{t('title')}</h2>
        <p className="referral-pitch">
          {t.rich('text', { ...REFERRAL_POINTS, points: (words) => <strong>{words}</strong> })}
        </p>
        {action()}
        <small className="referral-rules">{t('rules', { limit: REFERRAL_LIMIT, days: REFERRAL_LIMIT_DAYS })}</small>
        {referral?.canEnterCode ? (
          <form className="referral-enter" onSubmit={enter}>
            <label htmlFor="referral-code">{t('enterLabel', { days: REFERRAL_ENTRY_DAYS })}</label>
            <input
              id="referral-code"
              value={typed}
              maxLength={CODE_MAX}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder={t('enterPlaceholder')}
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            />
            <button type="submit" className="referral-button is-quiet" disabled={isBusy || typed.trim() === ''}>
              {t('enter')}
            </button>
          </form>
        ) : null}
      </div>
    </section>
  );
};
