'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { type EvidencePurpose, evidenceTypeOf, type IEvidence, takesVideo, uploadEvidence } from '../utils/evidence';

type Files = readonly IEvidence[];

/** Uploads each file as soon as it is chosen; `change` keeps the list. `onAdd`: somebody chose another file. */
const useEvidenceIn = (
  purpose: EvidencePurpose,
  files: Files,
  change: (next: (current: Files) => Files) => void,
  onAdd?: () => void,
) => {
  const t = useTranslations('requests');
  const problemText = useAccountProblem();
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
      change((current) => [...current, saved]);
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
      change((current) => current.filter((file) => file.id !== id));
    },
    clear: (): void => {
      change(() => []);
    },
  };
};

export type Evidence = ReturnType<typeof useEvidenceIn>;

/** The files of one request. */
export const useEvidence = (purpose: EvidencePurpose, onAdd?: () => void): Evidence => {
  const [files, setFiles] = useState<Files>([]);
  return useEvidenceIn(purpose, files, setFiles, onAdd);
};
