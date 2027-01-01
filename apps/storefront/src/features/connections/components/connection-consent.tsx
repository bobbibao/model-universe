'use client';

import { useTranslations } from 'next-intl';
import { type SubmitEvent, useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/empty-state';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { ApiProblem, answerOf, visitorApi } from '@/lib/api/visitor-api';
import { areasOf, type ConnectionRequest, type Scope, withScope } from '../utils/connection';

const PATH = '/api/v1/connections/requests/{requestId}';
/** It has ended, began in another browser, or is an id nobody gave out. */
const GONE: ReadonlySet<string | undefined> = new Set(['CONNECTION_REQUEST_ENDED', 'INVALID_REQUEST']);

interface IConsentFormProps {
  readonly requestId: string;
  readonly request: ConnectionRequest;
}

const ConsentForm = ({ requestId, request }: IConsentFormProps) => {
  const t = useTranslations('connections');
  const problemText = useAccountProblem();
  const { application, returnHost, isOnOwnComputer, account, scopes } = request;
  const [allowed, setAllowed] = useState<readonly Scope[]>(scopes);
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const params = { path: { requestId } };

  const answer = async (send: () => Promise<{ readonly continueTo: string }>): Promise<void> => {
    setIsBusy(true);
    setProblem(undefined);
    try {
      const { continueTo } = await send();
      // The buttons stay off while the browser goes back to the application.
      globalThis.location.assign(continueTo);
    } catch (error) {
      setProblem(problemText(error));
      setIsBusy(false);
    }
  };
  const allow = (event: SubmitEvent): void => {
    event.preventDefault();
    void answer(() => answerOf(visitorApi().POST(`${PATH}/allow`, { params, body: { scopes: [...allowed] } })));
  };

  const box = (scope: Scope, label: string) => (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="size-5 accent-navy-950"
        checked={allowed.includes(scope)}
        onChange={({ target }) => {
          setAllowed(withScope(scopes, allowed, scope, target.checked));
        }}
      />
      {label}
    </label>
  );

  return (
    <form className="mt-6 flex flex-col gap-5" onSubmit={allow}>
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-3">
        <dt className="text-muted">{t('account')}</dt>
        <dd className="mb-2 font-semibold break-all sm:mb-0">{account}</dd>
        <dt className="text-muted">{t('returnsTo')}</dt>
        <dd className="font-semibold break-all">{isOnOwnComputer ? t('ownComputer', { returnHost }) : returnHost}</dd>
      </dl>
      {isOnOwnComputer ? (
        <p className="rounded-control border border-amber-300 bg-amber-50 p-3.5 text-sm leading-6 text-ink">
          {t('ownComputerNote', { application })}
        </p>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('mayDo')}</legend>
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4">
          {areasOf(scopes).map(({ area, read, write }) => (
            <div
              key={area}
              role="group"
              aria-label={t(`areas.${area}`)}
              className="flex flex-wrap items-center gap-x-5 py-1"
            >
              <span aria-hidden className="basis-full pt-2 text-sm sm:flex-1 sm:basis-auto sm:pt-0">
                {t(`areas.${area}`)}
              </span>
              {read ? box(read, t('see')) : null}
              {write ? box(write, t('change')) : null}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs leading-5 text-muted">{t('asksFirst')}</p>
      </fieldset>
      <p className="text-xs leading-5 text-muted">{t('ends')}</p>
      {problem === undefined ? null : (
        <Notice tone="danger">
          <p>{problem}</p>
        </Notice>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="mu-button" disabled={isBusy || allowed.length === 0}>
          {t('allow')}
        </button>
        <button
          type="button"
          className="mu-button-secondary"
          disabled={isBusy}
          onClick={() => {
            void answer(() => answerOf(visitorApi().POST(`${PATH}/refuse`, { params })));
          }}
        >
          {t('refuse')}
        </button>
      </div>
    </form>
  );
};

/** Where an application sends a customer who connects it. */
export const ConnectionConsent = ({ requestId }: { readonly requestId: string }) => {
  const t = useTranslations('connections');
  const tAccount = useTranslations('account');
  const problemText = useAccountProblem();
  const [request, setRequest] = useState<ConnectionRequest | null>();
  const [problem, setProblem] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setRequest(await answerOf(visitorApi().GET(PATH, { params: { path: { requestId } } })));
    } catch (error) {
      if (error instanceof ApiProblem && (error.isNotFound || GONE.has(error.reason))) setRequest(null);
      else setProblem(problemText(error));
    }
  }, [problemText, requestId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (problem !== undefined)
    return (
      <EmptyState icon="shield" title={problem}>
        <button
          type="button"
          className="mu-button"
          onClick={() => {
            void load();
          }}
        >
          {tAccount('retry')}
        </button>
      </EmptyState>
    );
  if (request === undefined)
    return (
      <p role="status" className="mu-note py-8">
        {tAccount('loading')}
      </p>
    );
  if (request === null) return <EmptyState icon="shield" title={t('goneTitle')} description={t('goneNote')} />;
  return (
    <section aria-labelledby="consent-title" className="mx-auto max-w-xl">
      <h1 id="consent-title" className="text-title-sm font-semibold text-navy-950">
        {t('askTitle', { application: request.application })}
      </h1>
      <ConsentForm requestId={requestId} request={request} />
    </section>
  );
};
