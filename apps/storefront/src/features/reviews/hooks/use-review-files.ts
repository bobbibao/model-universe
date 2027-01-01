import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { evidenceTypeOf, type IEvidence, uploadEvidence } from '@/features/requests/utils/evidence';

export const MAX_FILES = 6;
const MAX_FILE_BYTES = 50 * 1024 * 1024;

/** The photos and videos of a review, uploaded as soon as they are chosen. */
export const useReviewFiles = (initialFiles: readonly IEvidence[] = []) => {
  const t = useTranslations('reviewForm');
  const { notify } = useToast();
  const [files, setFiles] = useState<readonly IEvidence[]>(initialFiles);
  const [isUploading, setIsUploading] = useState(false);

  const isTaken = (file: File): boolean => {
    const refusal = file.size > MAX_FILE_BYTES ? 'tooLarge' : 'wrongType';
    if (refusal === 'wrongType' && evidenceTypeOf('review', file)) return true;
    notify({ tone: 'danger', title: t(refusal, { name: file.name }) });
    return false;
  };

  const add = async (chosen: readonly File[]): Promise<void> => {
    const taken = chosen.filter(isTaken);
    const free = MAX_FILES - files.length;
    if (taken.length > free) notify({ tone: 'warning', title: t('tooMany', { max: MAX_FILES }) });
    setIsUploading(true);
    try {
      // One after the other, so that they keep the order in which they were chosen.
      for (const file of taken.slice(0, free)) {
        const mimeType = evidenceTypeOf('review', file);
        if (!mimeType) continue;
        const saved = await uploadEvidence('review', file, mimeType);
        setFiles((current) => [...current, saved]);
      }
    } catch {
      notify({ tone: 'danger', title: t('uploadFailed') });
    } finally {
      setIsUploading(false);
    }
  };

  return {
    files,
    isUploading,
    add,
    remove: (id: number): void => {
      setFiles((current) => current.filter((file) => file.id !== id));
    },
  };
};
