'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { type EvidencePurpose, evidenceTypeOf, type IEvidence, takesVideo, uploadEvidence } from './evidence';

/** The files of one request, each uploaded as soon as it is chosen. `onAdd`: somebody chose another file. */
export const useEvidence = (purpose: EvidencePurpose, onAdd?: () => void) => {
  const t = useTranslations('requests');
  const problemText = useAccountProblem();
  const [files, setFiles] = useState<readonly IEvidence[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [problem, setProblem] = useState<string>();

  const add = async (file: File): Promise<void> => {
    onAdd?.();
    const mimeType = evidenceTypeOf(purpose, file);
    if (!mimeType) {
      setProblem(t(takesVideo(purpose) ? 'photoOrVideoOnly' : 'photoOnly'));
      return;
    }
    setProblem(undefined);
    setIsUploading(true);
    try {
      const saved = await uploadEvidence(purpose, file, mimeType);
      setFiles((current) => [...current, saved]);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsUploading(false);
    }
  };

  return {
    purpose,
    files,
    ids: files.map(({ id }) => id),
    isUploading,
    problem,
    add,
    remove: (id: number): void => {
      setFiles((current) => current.filter((file) => file.id !== id));
    },
    clear: (): void => {
      setFiles([]);
    },
  };
};

export type Evidence = ReturnType<typeof useEvidence>;
