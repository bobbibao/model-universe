'use client';

import { Button } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useSending } from '@/features/account/use-sending';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { EvidenceLinks } from '@/features/requests/components/evidence-links';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Hold } from '../hold';

const MAX_FILES = 10;

export interface IHoldEvidenceIslandProps {
  readonly hold: Hold;
  readonly canAdd: boolean;
  readonly onChange: (hold: Hold) => void;
}

/** Photos of a transfer made by hand. They help the shop find the money and confirm nothing. */
export const HoldEvidenceIsland = ({ hold, canAdd, onChange }: IHoldEvidenceIslandProps) => {
  const t = useTranslations('holds');
  const { notify } = useToast();
  const evidence = useEvidence('reservation_payment');
  const { isSending, problem, send } = useSending();

  const attach = (): Promise<void> =>
    send(async () => {
      const params = { path: { reservationId: hold.id } };
      const body = { evidenceIds: evidence.ids };
      onChange(await answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/evidence', { params, body })));
      evidence.clear();
      notify({ tone: 'success', title: t('evidenceSent') });
    });

  return (
    <div className="space-y-4">
      <EvidenceLinks files={hold.evidence} />
      {canAdd ? (
        <EvidenceField evidence={evidence} label={t('addEvidence')} hint={t('evidenceNote')} maxFiles={MAX_FILES} />
      ) : null}
      {evidence.files.length > 0 ? (
        <Button type="button" isLoading={isSending} disabled={evidence.isUploading} onClick={() => void attach()}>
          {t('sendEvidence')}
        </Button>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};
