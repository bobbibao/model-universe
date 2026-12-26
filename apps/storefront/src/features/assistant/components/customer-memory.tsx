'use client';

import type { operations } from '@mu/api-client';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '@/components/feedback/empty-state';
import { LineIcon } from '@/components/icons/line-icon';
import { Modal } from '@/components/dialogs/modal';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

type Memory = operations['CustomerMemoryController_get_v1']['responses'][200]['content']['application/json'];
type Fact = Memory['facts'][number];

/** What the assistant reads of the account, and what the customer told it, which they can delete. */
export const CustomerMemory = () => {
  const t = useTranslations('assistantMemory');
  const tAccount = useTranslations('account');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [memory, setMemory] = useState<Memory>();
  const [problem, setProblem] = useState<string>();
  const [removing, setRemoving] = useState<Fact | 'all'>();
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setMemory(await answerOf(visitorApi().GET('/api/v1/assistant/memory')));
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (what: Fact | 'all'): Promise<void> => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await (what === 'all'
        ? answerOf(visitorApi().DELETE('/api/v1/assistant/memory'))
        : answerOf(
            visitorApi().DELETE('/api/v1/assistant/memory/{factId}', { params: { path: { factId: what.id } } }),
          ));
      notify({ tone: 'success', title: t('removed') });
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsBusy(false);
    }
    setRemoving(undefined);
    await load();
  };

  return (
    <section aria-labelledby="assistant-memory-title">
      <h2 id="assistant-memory-title" className="text-title-sm font-semibold text-navy-950">
        {t('title')}
      </h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">{t('intro')}</p>

      {problem === undefined ? null : (
        <Notice tone="danger" className="mt-6">
          <p>{problem}</p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="min-h-11 cursor-pointer font-semibold underline"
          >
            {tAccount('retry')}
          </button>
        </Notice>
      )}
      {memory === undefined && problem === undefined ? (
        <p role="status" className="mt-6 text-sm text-muted">
          {t('loading')}
        </p>
      ) : null}

      {memory ? (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-strokedark dark:bg-boxdark">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-title-xsm font-semibold text-navy-950">{t('factsTitle')}</h3>
              {memory.facts.length > 0 ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-slate-600 hover:underline dark:text-slate-300"
                  onClick={() => {
                    setRemoving('all');
                  }}
                >
                  {t('removeAll')}
                </button>
              ) : null}
            </div>
            {memory.facts.length === 0 ? (
              <EmptyState icon="users" title={t('empty')} description={t('delay')} />
            ) : (
              <>
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-strokedark">
                  {memory.facts.map((fact) => (
                    <li key={fact.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-muted">{t(`kinds.${fact.kind}`)}</p>
                        <p className="font-medium wrap-anywhere text-ink">{fact.text}</p>
                        <p className="mt-0.5 text-sm wrap-anywhere text-muted">{t('quote', { quote: fact.quote })}</p>
                      </div>
                      <button
                        type="button"
                        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600"
                        aria-label={t('removeOne', { text: fact.text })}
                        onClick={() => {
                          setRemoving(fact);
                        }}
                      >
                        <LineIcon name="close" size={16} />
                        {t('remove')}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-muted">{t('delay')}</p>
              </>
            )}
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-strokedark dark:bg-boxdark">
            <h3 className="text-title-xsm font-semibold text-navy-950">{t('usedTitle')}</h3>
            {memory.used.length === 0 ? (
              <p className="mt-2 text-sm leading-6 text-muted">{t('usedNothing')}</p>
            ) : (
              <>
                <p className="mt-2 text-sm leading-6 text-muted">{t('usedNote')}</p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">
                  {memory.used.map((kind) => (
                    <li key={kind}>{t(`used.${kind}`)}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      ) : null}

      {removing === undefined ? null : (
        <Modal
          title={t(removing === 'all' ? 'removeAllTitle' : 'removeTitle')}
          onClose={() => {
            if (!isBusy) setRemoving(undefined);
          }}
          footer={
            <>
              <button
                type="button"
                className="mu-button-secondary"
                disabled={isBusy}
                onClick={() => {
                  setRemoving(undefined);
                }}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-md bg-danger px-4 py-2 font-semibold text-white hover:opacity-90 disabled:opacity-60"
                disabled={isBusy}
                onClick={() => {
                  void remove(removing);
                }}
              >
                {isBusy ? t('processing') : t('remove')}
              </button>
            </>
          }
        >
          <p className="text-sm text-body">{removing === 'all' ? t('removeAllNote') : removing.text}</p>
        </Modal>
      )}
    </section>
  );
};
