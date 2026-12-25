'use client';

import { useTranslations } from 'next-intl';
import { type ChangeEvent, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { type EvidencePurpose, evidenceTypeOf, type IEvidence, uploadEvidence } from '@/features/requests/evidence';

const MAX_FILES = 12;

/** Private photos of papers, one at a time from a plain file field; each is uploaded as soon as it is chosen. */
export const usePhotoInput = (purpose: EvidencePurpose) => {
  const t = useTranslations('requests');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [files, setFiles] = useState<readonly IEvidence[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const add = async (file: File): Promise<void> => {
    const mimeType = evidenceTypeOf(purpose, file);
    if (!mimeType) {
      notify({ tone: 'danger', title: t('photoOnly') });
      return;
    }
    setIsUploading(true);
    try {
      const saved = await uploadEvidence(purpose, file, mimeType);
      setFiles((current) => [...current, saved]);
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsUploading(false);
    }
  };
  const onChange = ({ target }: ChangeEvent<HTMLInputElement>): void => {
    const file = target.files?.[0];
    target.value = '';
    if (file) void add(file);
  };

  return { files, isUploading, isFull: files.length >= MAX_FILES, onChange };
};
