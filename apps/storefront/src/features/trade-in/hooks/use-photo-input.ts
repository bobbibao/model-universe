'use client';

import { useTranslations } from 'next-intl';
import { type ChangeEvent, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import {
  type EvidencePurpose,
  evidenceTypeOf,
  type IEvidence,
  uploadEvidence,
} from '@/features/requests/utils/evidence';

const MAX_FILES = 12;

export interface IPhotoInputOptions {
  readonly max?: number;
  /** Photos sent before, to keep or to take off. */
  readonly sent?: readonly IEvidence[];
}

/** Private photos of papers from a plain file field; each is uploaded as soon as it is chosen. */
export const usePhotoInput = (purpose: EvidencePurpose, { max = MAX_FILES, sent = [] }: IPhotoInputOptions = {}) => {
  const t = useTranslations('requests');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [files, setFiles] = useState(sent);
  const [isUploading, setIsUploading] = useState(false);

  const upload = async (file: File): Promise<void> => {
    const mimeType = evidenceTypeOf(purpose, file);
    if (!mimeType) {
      notify({ tone: 'danger', title: t('photoOnly') });
      return;
    }
    const saved = await uploadEvidence(purpose, file, mimeType);
    setFiles((current) => [...current, saved]);
  };
  const add = async (chosen: readonly File[]): Promise<void> => {
    setIsUploading(true);
    try {
      for (const file of chosen) await upload(file);
    } catch (error) {
      // What was uploaded before stays.
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsUploading(false);
    }
  };
  const onChange = ({ target }: ChangeEvent<HTMLInputElement>): void => {
    const chosen = [...(target.files ?? [])].slice(0, max - files.length);
    target.value = '';
    if (chosen.length > 0) void add(chosen);
  };
  const remove = (id: number): void => {
    setFiles((current) => current.filter((file) => file.id !== id));
  };

  return { files, isUploading, isFull: files.length >= max, onChange, remove };
};
