'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmModal } from '@/components/dialogs/confirm-modal';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { useCopy } from '@/hooks/use-copy';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { areasOf, type Connection, type OwnConnections } from '../utils/connection';

const STEPS = ['claude', 'chatgpt'] as const;

const HowToConnect = ({ address }: { readonly address: string }) => {
  const t = useTranslations('connections');
  const tCommon = useTranslations('common');
  const copy = useCopy();
  return (
    <section aria-labelledby="connections-how" className="rounded-xl border border-slate-200/90 bg-white p-5">
      <h2 id="connections-how" className="text-base font-semibold text-navy-950">
        {t('howTitle')}
      </h2>
      <p className="mt-3 text-sm text-muted">{t('address')}</p>
      <p className="mt-1 text-sm font-semibold break-all text-navy-950">{address}</p>
      <button
        type="button"
        className="mu-button-secondary mt-3"
        onClick={() => {
          copy(address, t('copied'), tCommon('copyFailed'));
        }}
      >
        {t('copy')}
      </button>
      <ul className="mt-4 space-y-2 text-sm leading-6 text-body">
        {STEPS.map((application) => (
          <li key={application}>{t(`steps.${application}`)}</li>
        ))}
      </ul>
    </section>
  );
};

const ConnectionCard = ({ connection, onEnd }: { readonly connection: Connection; readonly onEnd: () => void }) => {
  const t = useTranslations('connections');
  const format = useFormatter();
  const { application, returnHost, scopes, lastUsedAt, expiresAt } = connection;
  const day = (at: string) => format.dateTime(new Date(at), { dateStyle: 'medium' });
  return (
    <li className="rounded-xl border border-slate-200/90 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-navy-950">{application}</h3>
          <p className="text-xs break-all text-muted">{returnHost}</p>
        </div>
        <button
          type="button"
          className="min-h-11 cursor-pointer text-sm font-semibold text-danger hover:underline"
          aria-label={t('endOne', { application })}
          onClick={onEnd}
        >
          {t('end')}
        </button>
      </div>
      <ul className="mt-2 text-sm leading-6 text-body">
        {areasOf(scopes).map(({ area, write }) => (
          <li key={area}>{t(write ? 'mayChange' : 'maySee', { area: t(`areas.${area}`) })}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {lastUsedAt === null ? t('neverUsed') : t('lastUsed', { day: day(lastUsedAt) })}{' '}
        {t('expires', { day: day(expiresAt) })}
      </p>
    </li>
  );
};

/** Claude, ChatGPT and others that a customer let into the account, and the way to end or add one. */
export const ConnectionList = () => {
  const t = useTranslations('connections');
  const tAccount = useTranslations('account');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [own, setOwn] = useState<OwnConnections>();
  const [problem, setProblem] = useState<string>();
  const [ending, setEnding] = useState<Connection>();

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setOwn(await answerOf(visitorApi().GET('/api/v1/connections')));
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [problemText]);
  useEffect(() => {
    void load();
  }, [load]);

  const end = async ({ id, application }: Connection): Promise<void> => {
    try {
      const params = { path: { connectionId: id } };
      await answerOf(visitorApi().DELETE('/api/v1/connections/{connectionId}', { params }));
      notify({ tone: 'success', title: t('ended', { application }) });
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    }
    setEnding(undefined);
    await load();
  };

  return (
    <section aria-labelledby="connections-title">
      <h1 id="connections-title" className="text-title-sm font-semibold text-navy-950">
        {t('title')}
      </h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">{t('intro')}</p>
      {problem === undefined ? null : (
        <Notice tone="danger" className="mt-6">
          <p>{problem}</p>
          <button
            type="button"
            className="min-h-11 cursor-pointer font-semibold underline"
            onClick={() => {
              void load();
            }}
          >
            {tAccount('retry')}
          </button>
        </Notice>
      )}
      {own === undefined && problem === undefined ? (
        <p role="status" className="mt-6 text-sm text-muted">
          {tAccount('loading')}
        </p>
      ) : null}
      {own ? (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
          {own.connections.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-muted">{t('none')}</p>
          ) : (
            <ul className="space-y-3">
              {own.connections.map((connection) => (
                <ConnectionCard
                  key={connection.id}
                  connection={connection}
                  onEnd={() => {
                    setEnding(connection);
                  }}
                />
              ))}
            </ul>
          )}
          {own.isOn ? (
            <HowToConnect address={own.address} />
          ) : (
            <p className="rounded-control border border-amber-300 bg-amber-50 p-3.5 text-sm leading-6 text-ink">
              {t('isOff')}
            </p>
          )}
        </div>
      ) : null}
      {ending ? (
        <ConfirmModal
          isDanger
          title={t('endTitle', { application: ending.application })}
          confirmLabel={t('end')}
          onConfirm={() => end(ending)}
          onClose={() => {
            setEnding(undefined);
          }}
        >
          {t('endNote')}
        </ConfirmModal>
      ) : null}
    </section>
  );
};
