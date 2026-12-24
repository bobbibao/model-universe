'use client';

import { Button, FormField, Icon, Skeleton, Textarea, Timeline } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { ReturnOffer } from '../components/return-offer';
import type { ReturnCase } from '../return';

const NOTE_MAX = 1000;
type Decision = 'accepted' | 'rejected';

export interface IReturnCaseIslandProps {
  readonly returnId: number;
  readonly onAnswered: () => void;
}

/** One return: its files, the offers of the shop and the answer of the customer. */
export const ReturnCaseIsland = ({ returnId, onAnswered }: IReturnCaseIslandProps) => {
  const t = useTranslations('returns');
  const { time } = useShopFormat();
  const problemText = useAccountProblem();
  const [value, setValue] = useState<ReturnCase>();
  const [note, setNote] = useState('');
  const [sending, setSending] = useState<Decision>();
  const [problem, setProblem] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    try {
      setValue(await answerOf(visitorApi().GET('/api/v1/returns/{returnId}', { params: { path: { returnId } } })));
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [returnId, problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (decision: Decision, expectedVersion: number): Promise<void> => {
    setProblem(undefined);
    setSending(decision);
    const wish = decision === 'rejected' ? note.trim() : '';
    try {
      setValue(
        await answerOf(
          visitorApi().POST('/api/v1/returns/{returnId}/decision', {
            params: { path: { returnId } },
            body: { decision, expectedVersion, ...(wish === '' ? {} : { note: wish }) },
          }),
        ),
      );
      onAnswered();
    } catch (error) {
      setProblem(problemText(error));
      // The shop may have changed its offer meanwhile.
      await load();
    } finally {
      setSending(undefined);
    }
  };

  if (!value)
    return problem === undefined ? (
      <Skeleton className="h-32 rounded-card" />
    ) : (
      <div className="space-y-3">
        <Notice tone="danger">{problem}</Notice>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setProblem(undefined);
            void load();
          }}
        >
          {t('retry')}
        </Button>
      </div>
    );

  const { resolutionTerms: terms, resolutionStatus, resolutionVersion, evidence, events, customerNote, status } = value;
  const isOffered = resolutionStatus === 'offered';

  return (
    <div className="space-y-4">
      {customerNote ? (
        <p className="text-sm wrap-anywhere text-muted">{t('yourNote', { note: customerNote })}</p>
      ) : null}
      {evidence.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {evidence.map(({ id, originalName }) => (
            <li key={id} className="max-w-full">
              <a
                href={`/api/v1/files/${String(id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-control border border-ivory-line px-3 text-sm text-ink hover:border-brand"
              >
                <span className="min-w-0 truncate">{originalName}</span>
                <Icon name="external-link" size={14} />
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {terms ? <ReturnOffer terms={terms} version={resolutionVersion} /> : null}
      {!terms && status !== 'REJECTED' ? <p className="text-sm text-muted">{t('underReview')}</p> : null}

      {isOffered ? (
        <div className="space-y-4">
          <p className="text-sm leading-6 text-ink">
            {t(terms?.replacement ? 'acceptReplacement' : terms?.refundVnd ? 'acceptRefund' : 'acceptTerms')}
          </p>
          <FormField label={t('reviseNote')}>
            {({ hasError, ...attrs }) => (
              <Textarea
                {...attrs}
                hasError={hasError}
                rows={2}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                }}
              />
            )}
          </FormField>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              isLoading={sending === 'accepted'}
              disabled={sending !== undefined}
              onClick={() => void answer('accepted', resolutionVersion)}
            >
              {t('accept')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              isLoading={sending === 'rejected'}
              disabled={sending !== undefined}
              onClick={() => void answer('rejected', resolutionVersion)}
            >
              {t('revise')}
            </Button>
          </div>
        </div>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}

      {events.length > 0 ? (
        <Timeline
          aria-label={t('history')}
          size="sm"
          items={events.map(({ id, action, version, note: eventNote, fulfillment, createdAt }) => ({
            id: String(id),
            title: `${t(`events.${action}`)} · ${t('version', { version })}`,
            description: eventNote ?? fulfillment?.details,
            timestamp: time(createdAt),
            status: 'completed',
          }))}
        />
      ) : null}
    </div>
  );
};
