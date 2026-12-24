'use client';

import { Button, FormField, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import type { EvidencePurpose } from '@/features/requests/evidence';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { NOTE_MAX } from '../trade-in';

export interface ISendEvidenceIslandProps {
  readonly purpose: EvidencePurpose;
  readonly label: string;
  readonly hint: string;
  readonly submitLabel: string;
  /** Also lets the customer write something about the files. */
  readonly hasNote?: boolean;
  readonly onSend: (evidenceIds: number[], note: string) => Promise<void>;
}

/** Files that go to a request which is already at the shop. */
export const SendEvidenceIsland = ({
  purpose,
  label,
  hint,
  submitLabel,
  hasNote = false,
  onSend,
}: ISendEvidenceIslandProps) => {
  const t = useTranslations('tradeIn');
  const evidence = useEvidence(purpose);
  const { isSending, problem, send } = useSending();
  const [note, setNote] = useState('');

  return (
    <div className="space-y-4">
      <EvidenceField evidence={evidence} label={label} hint={hint} isRequired />
      {hasNote ? (
        <FormField label={t('noteForShop')}>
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
      ) : null}
      <Button
        type="button"
        isLoading={isSending}
        disabled={evidence.isUploading || evidence.files.length === 0}
        onClick={() => {
          void send(async () => {
            await onSend(evidence.ids, note.trim());
            evidence.clear();
            setNote('');
          });
        }}
      >
        {submitLabel}
      </Button>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};
