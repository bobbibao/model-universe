'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useRequest } from '@/features/requests/hooks/use-request';
import { useSession } from '@/features/session/components/session-provider';
import { useRequestKey } from '@/hooks/use-request-key';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { PartnerHistory, PartnerProfile } from './partner-profile';
import { askPartner, canRevise, hasSellerAccount, type Partner, type PartnerApplication } from '../utils/partner';
import type { PartnerStep } from '../utils/partner';
import { PartnerBank } from './partner-bank';
import { PartnerForm } from './partner-form';

const Workspace = () => {
  const t = useTranslations('partner');
  const tBank = useTranslations('partnerBank');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const withKey = useRequestKey();
  const { request: partner, error, reload, step } = useRequest(askPartner);
  const [isBusy, setIsBusy] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const send = async (work: () => Promise<Partner | null>, done: string): Promise<void> => {
    setIsBusy(true);
    try {
      await step(work);
      setIsEditing(false);
      notify({ tone: 'success', title: done });
    } catch (failure) {
      notify({ tone: 'danger', title: problemText(failure) });
    } finally {
      setIsBusy(false);
    }
  };
  const take = (partnerId: number, body: PartnerStep, done: string): void => {
    void send(async () => {
      const params = { path: { partnerId } };
      const call = visitorApi().POST('/api/v1/partners/application/{partnerId}/actions', { params, body });
      return (await answerOf(call)).partner;
    }, done);
  };
  const sendApplication = (application: PartnerApplication, evidenceIds: number[]): void => {
    const body = { application, evidenceIds, termsAccepted: true } as const;
    if (partner) {
      take(partner.id, { ...body, action: 'revise', expectedVersion: partner.version }, t('revisionSent'));
      return;
    }
    void send(
      () =>
        withKey(body, async (requestKey) => {
          const params = { header: { 'idempotency-key': requestKey } };
          return (await answerOf(visitorApi().POST('/api/v1/partners/application', { params, body }))).partner;
        }),
      t('applicationSent'),
    );
  };

  const isRevisable = partner !== undefined && (partner === null || canRevise(partner));
  // While the shop looks at an application the form is out of the way; after a request it is open at once.
  const isFormOpen = isEditing || partner?.status !== 'submitted';
  return (
    <>
      {error === undefined ? null : (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <p>{problemText(error)}</p>
          <button type="button" className="mu-button" onClick={() => void reload()}>
            {tCommon('retry')}
          </button>
        </div>
      )}
      {partner === undefined && error === undefined && (
        <p className="mu-note mt-5" role="status">
          {tCommon('loading')}
        </p>
      )}
      <div className="mt-8 grid gap-6">
        <div className="min-w-0 space-y-6">
          {partner ? <PartnerProfile partner={partner} /> : null}
          {isRevisable && !isFormOpen && (
            <div className="mu-panel p-6">
              <p className="mu-note">{t('editWhilePendingNote')}</p>
              <button
                type="button"
                className="mu-button mt-3"
                onClick={() => {
                  setIsEditing(true);
                }}
              >
                {t('editWhilePending')}
              </button>
            </div>
          )}
          {isRevisable && isFormOpen && (
            <PartnerForm key={partner?.version ?? 'new'} partner={partner} isBusy={isBusy} onSend={sendApplication} />
          )}
          {partner && hasSellerAccount(partner) ? (
            <PartnerBank
              partner={partner}
              isBusy={isBusy}
              onStep={(body) => {
                take(partner.id, body, tBank(body.action === 'request_close' ? 'closeSent' : 'changeSent'));
              }}
            />
          ) : null}
          {partner ? <PartnerHistory events={partner.events} /> : null}
        </div>
      </div>
    </>
  );
};

export interface IPartnerWorkspaceProps {
  /** For who is not signed in. */
  readonly guest: ReactNode;
}

/** Applying to sell in the shop, and the profile of a seller. */
export const PartnerWorkspace = ({ guest }: IPartnerWorkspaceProps) => {
  const { account } = useSession();
  return account ? <Workspace key={account.id} /> : guest;
};
