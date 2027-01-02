import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useEvidence } from '@/features/requests/hooks/use-evidence';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { ReturnSummary } from '../utils/return';
import { EvidenceFiles } from './evidence-files';

const NOTE_MAX = 1000;

export interface IEvidenceAnswerProps {
  readonly returnId: number;
  readonly asked: NonNullable<ReturnSummary['evidenceRequest']>;
  readonly onAnswered: () => void;
}

/** What the shop still wants to see, and until when the customer may send it. */
export const EvidenceAnswer = ({ returnId, asked, onAnswered }: IEvidenceAnswerProps) => {
  const t = useTranslations('returns.evidenceAnswer');
  const tCommon = useTranslations('common');
  const { short } = useShownTime();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const busy = useRef(false);
  const evidence = useEvidence('return', () => {
    setProblem(undefined);
  });

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (busy.current || evidence.isUploading) return;
    if (evidence.ids.length === 0) {
      setProblem(t('fileRequired'));
      return;
    }
    busy.current = true;
    setIsBusy(true);
    try {
      const params = { path: { returnId } };
      const body = { evidenceIds: evidence.ids, note: note.trim() || null };
      await answerOf(visitorApi().POST('/api/v1/returns/{returnId}/evidence', { params, body }));
      notify({ tone: 'success', title: t('sent') });
      onAnswered();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      busy.current = false;
      setIsBusy(false);
    }
  };

  const shownProblem = problem ?? evidence.problem;
  return (
    <form
      onSubmit={(event) => void send(event)}
      aria-label={t('title')}
      className="mt-3 flex flex-col gap-3 rounded border border-warning p-3"
    >
      <p className="font-semibold">{t('title')}</p>
      <p className="whitespace-pre-line">{asked.note}</p>
      <p className="mu-note">{t('due', { time: short(asked.dueAt) })}</p>
      <EvidenceFiles evidence={evidence} label={t('files')} hint={t('filesNote')} />
      <label className="mu-field">
        {t('note')}
        <textarea
          rows={2}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </label>
      {shownProblem !== undefined && (
        <p className="text-sm text-danger" role="alert">
          {shownProblem}
        </p>
      )}
      <button type="submit" className="mu-button self-start" disabled={isBusy || evidence.isUploading}>
        {isBusy ? tCommon('processing') : t('send')}
      </button>
    </form>
  );
};
