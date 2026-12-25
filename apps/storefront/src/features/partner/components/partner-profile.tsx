'use client';

import { useTranslations } from 'next-intl';
import { evidencePath } from '@/features/requests/utils/evidence';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { canSell, maskedAccount, type Partner, PROFILE_FIELDS, shopNoteOf } from '../utils/partner';

export interface IPartnerProfileProps {
  readonly partner: Partner;
}

const Checks = ({ partner }: IPartnerProfileProps) => {
  const t = useTranslations('partner');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  const { identityVerifiedAt, bankVerifiedAt, maxListings, maxListingValueVnd } = partner;
  const checkedAt = (at: string | null): string => (at === null ? t('unverified') : dateTime(at));
  return (
    <>
      <p className="mu-note mt-4">{t('verifiedIdentity', { date: checkedAt(identityVerifiedAt) })}</p>
      <p className="mu-note">{t('verifiedBank', { date: checkedAt(bankVerifiedAt) })}</p>
      {maxListings !== null && (
        <p className="mu-note">{t('limits', { count: maxListings, value: money(maxListingValueVnd ?? 0) })}</p>
      )}
    </>
  );
};

/** What a seller told the shop, what the shop made of it and what comes next. */
export const PartnerProfile = ({ partner }: IPartnerProfileProps) => {
  const t = useTranslations('partner');
  const { id, status, application, evidence, pendingBankChange } = partner;
  const note = shopNoteOf(partner);
  return (
    <article className="mu-panel p-6">
      <p className="mu-eyebrow">
        #{id} · {pendingBankChange && status === 'verified' ? t('statusBankPending') : t(`statuses.${status}`)}
      </p>
      <h2 className="mu-heading mt-2 text-2xl">{application.displayName}</h2>
      <p className="mt-3 font-semibold">{t(`nextStep.${pendingBankChange ? 'bankPending' : status}`)}</p>
      {note === null ? null : (
        <div className="mt-3 rounded border border-amber-400/60 bg-amber-50 p-3 text-amber-900" role="note">
          <p className="text-sm font-semibold">
            {t(status === 'rejected' ? 'shopReasonRejected' : 'shopReasonChanges')}
          </p>
          <p className="mt-1 break-words">{note}</p>
        </div>
      )}
      <p className="mu-note mt-3">{t('verificationNote')}</p>
      {canSell(partner) && (
        <Link className="mu-button mt-4" href="/partner/inventory">
          {t('inventory')}
        </Link>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {PROFILE_FIELDS.map((key) => (
          <div key={key}>
            <p className="text-sm font-semibold">{t(`fields.${key}`)}</p>
            <p className="mu-note break-words">
              {key === 'bankAccount' ? maskedAccount(application[key]) : application[key]}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {evidence.map((file) => (
          <a key={file.id} className="underline" target="_blank" rel="noreferrer" href={evidencePath(file.id)}>
            {file.originalName}
          </a>
        ))}
      </div>
      <Checks partner={partner} />
    </article>
  );
};

/** Every step of the shop and the seller, the newest first. */
export const PartnerHistory = ({ events }: Pick<Partner, 'events'>) => {
  const t = useTranslations('partner');
  const { dateTime } = useShownTime();
  return (
    <article className="mu-panel p-6">
      <h2 className="mu-heading text-2xl">{t('history')}</h2>
      {events
        .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
        .map(({ id, action, createdAt, details: { reason } }) => (
          <div key={id} className="mt-5 border-l border-store-muted/30 pl-4">
            <strong>{t(t.has(`events.${action}`) ? `events.${action}` : 'events.other')}</strong>
            <p className="mu-note">{dateTime(createdAt)}</p>
            {typeof reason === 'string' && <p className="mu-note mt-2">{reason}</p>}
          </div>
        ))}
    </article>
  );
};
