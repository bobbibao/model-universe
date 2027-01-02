import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { ReturnTerms } from './return-terms';
import type { ReturnCase } from '../utils/return';

const NOTE_MAX = 1000;
type Decision = 'accepted' | 'rejected';

/** What happens before the first offer. */
const WAITING_TEXT = { waiting: 'pending', evidence: 'awaitingEvidence', confirmed: 'confirmed' } as const;

const acceptNoteOf = (terms: ReturnCase['resolutionTerms']) => {
  if (terms?.replacement) return 'acceptNote';
  return terms && terms.refundVnd > 0 ? 'acceptNoteRefund' : 'acceptNoteTerms';
};

interface IAnswerFormProps {
  readonly terms: ReturnCase['resolutionTerms'];
  readonly isBusy: boolean;
  readonly onAnswer: (decision: Decision, note: string) => void;
}

/** Takes the offer of the shop, or asks for another one. */
const AnswerForm = ({ terms, isBusy, onAnswer }: IAnswerFormProps) => {
  const t = useTranslations('supportResolution');
  const [note, setNote] = useState('');
  return (
    <div className="space-y-3">
      <p className="mu-note">{t(acceptNoteOf(terms))}</p>
      <label className="mu-field">
        {t('reviseNote')}
        <textarea
          value={note}
          maxLength={NOTE_MAX}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="mu-button"
          disabled={isBusy}
          onClick={() => {
            onAnswer('accepted', '');
          }}
        >
          {t('accept')}
        </button>
        <button
          type="button"
          className="mu-button mu-button-secondary"
          disabled={isBusy}
          onClick={() => {
            onAnswer('rejected', note.trim());
          }}
        >
          {t('reject')}
        </button>
      </div>
    </div>
  );
};

const Decisions = ({ events }: Pick<ReturnCase, 'events'>) => {
  const t = useTranslations('supportResolution');
  const { dateTime } = useShownTime();
  return (
    <div>
      <h4 className="font-bold">{t('history')}</h4>
      <ol className="mt-3 space-y-2">
        {events.map(({ id, action, createdAt, version, note }) => (
          <li key={id} className="mu-note">
            {t(`events.${action}`)} · {dateTime(createdAt)}
            {version > 0 && ` · ${t('version', { version })}`}
            {note !== null && (
              <span className="block whitespace-pre-line">
                {t(action === 'rejected' ? 'reviseNoteShown' : 'noteShown', { note })}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
};

export interface IReturnCasePanelProps {
  readonly returnId: number;
  readonly onAnswered: () => void;
}

/** One return: the offers of the shop and the answers of the customer. */
export const ReturnCasePanel = ({ returnId, onAnswered }: IReturnCasePanelProps) => {
  const t = useTranslations('supportResolution');
  const tReturns = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [value, setValue] = useState<ReturnCase>();
  const [hasFailed, setHasFailed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setValue(await answerOf(visitorApi().GET('/api/v1/returns/{returnId}', { params: { path: { returnId } } })));
      setHasFailed(false);
    } catch (error) {
      setHasFailed(true);
      notify({ tone: 'danger', title: problemText(error) });
    }
  }, [returnId, notify, problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!value)
    return hasFailed ? (
      <button
        type="button"
        className="mu-button mu-button-secondary"
        onClick={() => {
          void load();
        }}
      >
        {tCommon('retry')}
      </button>
    ) : (
      <p role="status" className="mu-note">
        {tCommon('loading')}
      </p>
    );

  const { stage, resolutionTerms: terms, resolutionVersion: version, events } = value;
  const state = value.resolutionStatus ?? 'pending';

  const answer = async (decision: Decision, note: string): Promise<void> => {
    setIsBusy(true);
    try {
      const params = { path: { returnId } };
      const body = { decision, expectedVersion: version, ...(note === '' ? {} : { note }) };
      setValue(await answerOf(visitorApi().POST('/api/v1/returns/{returnId}/decision', { params, body })));
      onAnswered();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      // The shop may have changed its offer meanwhile.
      await load();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="mt-5 space-y-4 border-t border-slate-200 pt-5">
      <h4 className="text-xl font-bold">{t(state === 'accepted' || state === 'resolved' ? 'title' : 'outcome')}</h4>
      <p role="status" className="mu-note">
        {state === 'pending' ? tReturns(`stage.${stage}`) : t(`state.${state}`)}
      </p>
      {terms && <ReturnTerms terms={terms} version={version} />}
      {stage in WAITING_TEXT && <p className="mu-note">{t(WAITING_TEXT[stage as keyof typeof WAITING_TEXT])}</p>}
      {state === 'offered' && (
        <AnswerForm
          terms={terms}
          isBusy={isBusy}
          onAnswer={(decision, note) => {
            void answer(decision, note);
          }}
        />
      )}
      {events.length > 0 && <Decisions events={events} />}
    </section>
  );
};
