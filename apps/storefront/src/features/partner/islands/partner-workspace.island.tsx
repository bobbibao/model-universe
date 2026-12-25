'use client';

import { Button, EmptyState, Skeleton, StatusBadge, Timeline } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { SectionCard } from '@/features/checkout/components/section-card';
import { EvidenceLinks } from '@/features/requests/components/evidence-links';
import { ReasonActionIsland } from '@/features/requests/islands/reason-action.island';
import { useRequest } from '@/features/requests/use-request';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import {
  canRevise,
  canSell,
  hasSellerAccount,
  maskedAccount,
  type Partner,
  type PartnerApplication,
  type PartnerStep,
  shopNoteOf,
} from '../partner';
import { PartnerFormIsland } from './partner-form.island';
import { PayoutChangeIsland } from './payout-change.island';

const STATUS_LOOK = {
  submitted: 'pending',
  changes_requested: 'warning',
  verified: 'active',
  rejected: 'danger',
  restricted: 'warning',
  suspended: 'paused',
  closed: 'cancelled',
} as const;

const PROFILE_FIELDS = ['legalName', 'phone', 'pickupAddress', 'experience'] as const;

const askPartner = async (): Promise<Partner | null> =>
  (await answerOf(visitorApi().GET('/api/v1/partners/application'))).partner;

const Profile = ({ partner }: { readonly partner: Partner }) => {
  const t = useTranslations('partner');
  const { money, time } = useShopFormat();
  const { application, status, pendingBankChange, maxListings, maxListingValueVnd } = partner;
  const note = shopNoteOf(partner);
  const checks = [
    ['identityCheckedAt', partner.identityVerifiedAt],
    ['bankCheckedAt', partner.bankVerifiedAt],
  ] as const;

  return (
    <SectionCard
      title={application.displayName}
      action={
        <StatusBadge
          status={pendingBankChange ? 'pending' : STATUS_LOOK[status]}
          label={t(pendingBankChange ? 'statuses.bankPending' : `statuses.${status}`)}
        />
      }
    >
      <div className="space-y-5 text-sm leading-6 text-ink">
        <p className="text-base leading-7">{t(pendingBankChange ? 'next.bankPending' : `next.${status}`)}</p>
        {note === null ? null : (
          <Notice tone={status === 'rejected' ? 'danger' : 'success'}>
            <p className="font-semibold">{t(status === 'rejected' ? 'refusedBecause' : 'shopAsks')}</p>
            <p className="wrap-anywhere">{note}</p>
          </Notice>
        )}
        {canSell(partner) ? (
          <Button asChild>
            <Link href="/partner/inventory">{t('inventory')}</Link>
          </Button>
        ) : null}
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {PROFILE_FIELDS.map((key) => (
            <div key={key} className="min-w-0">
              <dt className="text-muted">{t(`fields.${key}`)}</dt>
              <dd className="wrap-anywhere whitespace-pre-line">{application[key]}</dd>
            </div>
          ))}
          <div className="min-w-0">
            <dt className="text-muted">{t('payoutAccount')}</dt>
            <dd className="wrap-anywhere">
              {application.bankName} · {maskedAccount(application.bankAccount)} · {application.accountHolder}
            </dd>
          </div>
          {checks.map(([key, at]) => (
            <div key={key}>
              <dt className="text-muted">{t(key)}</dt>
              <dd>{at === null ? t('notChecked') : time(at)}</dd>
            </div>
          ))}
          {maxListings === null ? null : (
            <div>
              <dt className="text-muted">{t('limits')}</dt>
              <dd>{t('limitsOf', { count: maxListings, value: money(maxListingValueVnd ?? 0) })}</dd>
            </div>
          )}
        </dl>
        <EvidenceLinks files={partner.evidence} />
        <p className="text-muted">{t('verificationNote')}</p>
      </div>
    </SectionCard>
  );
};

interface ISellerAccountProps {
  readonly partner: Partner;
  readonly take: (body: PartnerStep, done: string) => Promise<void>;
}

const SellerAccount = ({ partner, take }: ISellerAccountProps) => {
  const t = useTranslations('partner');
  const { pendingBankChange: pending, bankEvidence, version: expectedVersion } = partner;

  return (
    <SectionCard title={t('accountTitle')}>
      <div className="space-y-4 text-sm leading-6 text-ink">
        <p className="text-muted">{t('accountIntro')}</p>
        {pending ? (
          <div className="space-y-3 rounded-card border border-ivory-line p-4">
            <p className="font-semibold">{t('bankInReview')}</p>
            <p className="wrap-anywhere">
              {pending.bank.bankName} · {maskedAccount(pending.bank.bankAccount)} · {pending.bank.accountHolder}
            </p>
            <p className="wrap-anywhere text-muted">{pending.reason}</p>
            <EvidenceLinks files={bankEvidence} />
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-3">
            <PayoutChangeIsland
              key={expectedVersion}
              partner={partner}
              onSend={(change) => take(change, t('changeSent'))}
            />
            <ReasonActionIsland
              label={t('stopSelling')}
              title={t('stopSellingTitle')}
              description={t('stopSellingNote')}
              reasonLabel={t('stopSellingReason')}
              isDanger
              onSend={(reason) =>
                take({ action: 'request_close', expectedVersion, reason, termsAccepted: true }, t('stopped'))
              }
            />
          </div>
        )}
      </div>
    </SectionCard>
  );
};

interface IApplicationBody {
  readonly application: PartnerApplication;
  readonly evidenceIds: number[];
  readonly termsAccepted: true;
}

const Workspace = () => {
  const t = useTranslations('partner');
  const { time } = useShopFormat();
  const { notify } = useToast();
  const withKey = useRequestKey();
  const { request: partner, error, reload, step } = useRequest(askPartner);
  const problem = useShownProblem(error);
  const [isEditing, setIsEditing] = useState(false);

  if (partner === undefined) {
    if (problem === undefined)
      return (
        <div role="status">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-64 rounded-panel" />
        </div>
      );
    return (
      <EmptyState
        iconName="alert"
        title={problem}
        action={
          <Button type="button" onClick={() => void reload()}>
            {t('retry')}
          </Button>
        }
      />
    );
  }

  const apply = (body: IApplicationBody): Promise<void> =>
    step(() =>
      withKey(body, async (requestKey) => {
        const params = { header: { 'idempotency-key': requestKey } };
        return (await answerOf(visitorApi().POST('/api/v1/partners/application', { params, body }))).partner;
      }),
    );
  const take = async (body: PartnerStep, done: string): Promise<void> => {
    if (!partner) return;
    const params = { path: { partnerId: partner.id } };
    await step(async () => {
      const call = visitorApi().POST('/api/v1/partners/application/{partnerId}/actions', { params, body });
      return (await answerOf(call)).partner;
    });
    setIsEditing(false);
    notify({ tone: 'success', title: done });
  };

  // While the shop looks at an application the form is out of the way; after a request it is open at once.
  const isFormOpen = !partner || (canRevise(partner) && (partner.status !== 'submitted' || isEditing));
  return (
    <div className="space-y-6">
      {partner ? <Profile partner={partner} /> : null}
      {partner?.status === 'submitted' && !isEditing ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setIsEditing(true);
            }}
          >
            {t('edit')}
          </Button>
          <p className="text-sm text-muted">{t('editNote')}</p>
        </div>
      ) : null}
      {isFormOpen ? (
        <PartnerFormIsland
          key={partner?.version ?? 'new'}
          partner={partner}
          onSend={async (application, evidenceIds) => {
            const body = { application, evidenceIds, termsAccepted: true } as const;
            if (partner) {
              await take({ ...body, action: 'revise', expectedVersion: partner.version }, t('revisionSent'));
              return;
            }
            await apply(body);
            notify({ tone: 'success', title: t('applicationSent') });
          }}
        />
      ) : null}
      {partner && hasSellerAccount(partner) ? <SellerAccount partner={partner} take={take} /> : null}
      {partner ? (
        <SectionCard title={t('history')}>
          <Timeline
            aria-label={t('history')}
            size="sm"
            items={partner.events
              .toSorted((a, b) => b.id - a.id)
              .map(({ id, action, createdAt }) => ({
                id: String(id),
                title: t.has(`events.${action}`) ? t(`events.${action}`) : t('events.other'),
                timestamp: time(createdAt),
                status: 'completed',
              }))}
          />
        </SectionCard>
      ) : null}
    </div>
  );
};

/** Applying to sell in the shop, and the profile of a seller. */
export const PartnerWorkspaceIsland = () => {
  const t = useTranslations('partner');
  return (
    <AccountGateIsland guestIntro={t('guest')}>
      <Workspace />
    </AccountGateIsland>
  );
};
