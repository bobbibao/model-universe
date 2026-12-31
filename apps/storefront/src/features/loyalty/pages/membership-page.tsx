'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PromoIcon, type PromoIconName } from '@/components/icons/promo-icon';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { MemberCard } from '@/features/promotions/components/member-card';
import { useSession } from '@/features/session/components/session-provider';
import { ServiceHeader } from '@/features/services/components/service-header';
import { ServiceTerms } from '@/features/services/components/service-terms';
import { Link, useRouter } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Membership, WalletItem } from '../utils/membership';
import { useEntryText } from '../hooks/use-entry-text';
import { GiftDelivery } from '../components/gift-delivery';
import { OldPurchase } from '../components/old-purchase';
import { Rewards } from '../components/rewards';
import { Wallet } from '../components/wallet';

const HISTORY_ICONS: Readonly<Record<string, PromoIconName>> = {
  earn: 'bag',
  historical: 'bag',
  reverse: 'arrow',
  redeem: 'gift',
  spend: 'coin',
  restore: 'coin',
  checkin: 'calendar',
  wheel: 'wheel',
  mission: 'star',
};

const historyIcon = (kind: string): PromoIconName => HISTORY_ICONS[kind] ?? 'coin';

const PointsHistory = ({ history, rewards }: Pick<Membership, 'history' | 'rewards'>) => {
  const t = useTranslations('loyalty');
  const { locale, time } = useShopFormat();
  const textOf = useEntryText(rewards);

  return (
    <section className="membership-block">
      <header className="promo-section-head">
        <div>
          <h2>{t('history')}</h2>
        </div>
      </header>
      {history.length === 0 ? <p className="promo-empty">{t('historyEmpty')}</p> : null}
      <ol className="points-history">
        {history.map((entry) => {
          const { title, detail } = textOf(entry);
          const iconKey = entry.details.action === 'review_reward' ? 'mission' : entry.kind;
          return (
            <li key={entry.id}>
              <span className={`points-history-icon${entry.balanceDelta < 0 ? ' is-out' : ''}`}>
                <PromoIcon name={historyIcon(iconKey)} size={16} />
              </span>
              <span className="points-history-copy">
                <strong>{title}</strong>
                {detail === null ? null : <span className="points-history-detail">{detail}</span>}
                <small>
                  {time(entry.createdAt)}
                  {entry.balanceDelta > 0 && entry.lifetimeDelta === 0 ? ` · ${t('notForTier')}` : null}
                </small>
              </span>
              <b className={entry.balanceDelta < 0 ? 'is-out' : 'is-in'}>
                {entry.balanceDelta > 0 ? '+' : ''}
                {entry.balanceDelta.toLocaleString(locale)}
              </b>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export interface IMembershipPageProps {
  readonly embedded?: boolean;
  readonly onChange?: (overview: Membership) => void;
}

const OwnMembership = ({ onChange }: { readonly onChange?: ((overview: Membership) => void) | undefined }) => {
  const t = useTranslations('loyalty');
  const common = useTranslations('common');
  const { locale, date } = useShopFormat();
  const problemText = useAccountProblem();
  const [overview, setOverview] = useState<Membership>();
  const [problem, setProblem] = useState<string>();
  const [gift, setGift] = useState<WalletItem>();
  const requestId = useRef(0);

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++requestId.current;
    setProblem(undefined);
    try {
      const next = await answerOf(visitorApi().GET('/api/v1/loyalty'));
      if (ticket !== requestId.current) return;
      setOverview(next);
      onChange?.(next);
    } catch (error) {
      if (ticket !== requestId.current) return;
      setProblem(problemText(error));
    }
  }, [onChange, problemText]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const stats: readonly (readonly [string, number, PromoIconName])[] = overview
    ? [
        ['statsLifetime', overview.balances.lifetime, 'crown'],
        ['statsUsed', overview.balances.used, 'coin'],
        ...(overview.balances.debt > 0 ? ([['statsDebt', overview.balances.debt, 'info']] as const) : []),
      ]
    : [];

  return (
    <>
      {problem === undefined ? null : (
        <div role="alert" className="membership-notice">
          <span>{problem}</span>
          <button
            type="button"
            className="mu-button mu-button-secondary"
            onClick={() => {
              void load();
            }}
          >
            {common('retry')}
          </button>
        </div>
      )}

      {!overview && problem === undefined ? <div className="promo-skeleton" aria-busy="true" /> : null}

      {overview ? (
        <div className="membership">
          {!overview.active ? (
            <p role="status" className="membership-notice">
              <PromoIcon name="info" size={18} />
              {t('policyPending')}
            </p>
          ) : null}

          <div className="membership-top">
            <MemberCard
              member={{
                available: overview.balances.available,
                lifetime: overview.balances.lifetime,
                tier: overview.balances.tier,
                nextTier: overview.balances.nextTier,
                pending: {
                  orders: overview.pending.length,
                  points: overview.pending.reduce((sum, row) => sum + row.points, 0),
                },
              }}
            />
            <aside className="membership-pending">
              <h3>
                <PromoIcon name="clock" size={18} />
                {t('pendingTitle')}
              </h3>
              <p>{t('pendingText')}</p>
              {overview.pending.length > 0 ? (
                <ul>
                  {overview.pending.slice(0, 6).map((row) => (
                    <li key={row.orderId}>
                      <Link href="/user-profile?section=orders">
                        {t('pendingRow', { id: `MU${String(row.orderId)}` })}
                      </Link>
                      <span className={`membership-status is-${row.status.toLowerCase()}`}>
                        {row.creditsAt
                          ? t('orderStatus.RETURN_CONTROL', { date: date(row.creditsAt) })
                          : t(`orderStatus.${row.status}`)}
                      </span>
                      <b>+{row.points.toLocaleString(locale)}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <Link href="/uu-dai" className="membership-link">
                  {t('viewOffers')} <PromoIcon name="arrow" size={14} />
                </Link>
              )}
            </aside>
          </div>

          <div className="membership-stats">
            {stats.map(([key, value, icon]) => (
              <div key={key} className="membership-stat">
                <PromoIcon name={icon} />
                <span>
                  <small>{t(key)}</small>
                  <strong>{value.toLocaleString(locale)}</strong>
                </span>
              </div>
            ))}
          </div>

          <details className="membership-how">
            <summary>
              <PromoIcon name="info" size={18} />
              {t('howItWorks')}
            </summary>
            <p>{t('earning')}</p>
            <p>{t('benefits')}</p>
            <p>{t('tierNote')}</p>
          </details>

          <Rewards membership={overview} onRedeemed={load} />
          <Wallet items={overview.wallet} onGift={setGift} />
          {gift ? (
            <GiftDelivery
              key={gift.id}
              gift={gift}
              onSent={load}
              onClose={() => {
                setGift(undefined);
              }}
            />
          ) : null}
          <PointsHistory history={overview.history} rewards={overview.rewards} />
          <OldPurchase claims={overview.claims} onSent={load} />
        </div>
      ) : null}
    </>
  );
};

/** The points of a member and what they buy. */
export const MembershipPage = ({ embedded = false, onChange }: IMembershipPageProps) => {
  const t = useTranslations('loyalty');
  const common = useTranslations('common');
  const { status, account } = useSession();
  const tExperience = useTranslations('experience');
  const router = useRouter();
  const isElsewhere = account !== null && !embedded;

  // A member has this in the account.
  useEffect(() => {
    if (isElsewhere) router.replace('/user-profile?section=membership');
  }, [isElsewhere, router]);

  if (isElsewhere)
    return (
      <p role="status" className="account-loading">
        {common('loading')}
      </p>
    );

  return (
    <section className={embedded ? 'account-membership service-workspace' : 'mu-wrap service-workspace py-12'}>
      {embedded ? (
        <div className="account-section-heading">
          <div>
            <h2>{t('title')}</h2>
            <p>{t('intro')}</p>
          </div>
        </div>
      ) : (
        <ServiceHeader service="loyalty" title={t('title')} />
      )}

      {status !== 'loading' && !account ? (
        <>
          <ServiceTerms title={tExperience('serviceTerms')}>
            <p>{t('intro')}</p>
            <p>{t('earning')}</p>
            <p className="mu-note">{t('benefits')}</p>
          </ServiceTerms>
          <Link href="/auth/signin?redirect=/services/loyalty" className="mu-button">
            {t('signIn')}
          </Link>
        </>
      ) : null}

      {account && embedded ? <OwnMembership key={account.id} onChange={onChange} /> : null}
    </section>
  );
};
