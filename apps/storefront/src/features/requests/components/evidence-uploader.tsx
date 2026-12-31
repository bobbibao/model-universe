import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import {
  evidenceTypeOf,
  evidenceTypes,
  isVideo,
  type IUploadedFile,
  takesVideo,
  uploadEvidence,
} from '../utils/evidence';

const MAX_FILES = 12;
const USUAL_MIN_PHOTOS = 3;

export interface IEvidenceUploaderProps {
  readonly purpose: 'buyback' | 'pawn';
  readonly files: readonly IUploadedFile[];
  readonly onFiles: (change: (files: readonly IUploadedFile[]) => readonly IUploadedFile[]) => void;
  readonly onUploading?: (isUploading: boolean) => void;
  readonly minPhotos?: number;
  readonly isDisabled?: boolean;
}

/** The real photos of a unit as tiles, each uploaded as soon as it is chosen, and how many are still missing. */
export const EvidenceUploader = ({
  purpose,
  files,
  onFiles,
  onUploading,
  minPhotos = USUAL_MIN_PHOTOS,
  isDisabled = false,
}: IEvidenceUploaderProps) => {
  const t = useTranslations('itemCondition');
  const tRequests = useTranslations('requests');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [progress, setProgress] = useState<string>();
  const photos = files.filter(({ mimeType }) => !isVideo(mimeType)).length;
  const isAddDisabled = isDisabled || progress !== undefined;

  const add = async (file: File): Promise<void> => {
    const mimeType = evidenceTypeOf(purpose, file);
    if (!mimeType) {
      notify({ tone: 'danger', title: tRequests(takesVideo(purpose) ? 'photoOrVideoOnly' : 'photoOnly') });
      return;
    }
    const saved = await uploadEvidence(purpose, file, mimeType);
    const previewUrl = isVideo(mimeType) ? null : URL.createObjectURL(file);
    onFiles((current) => [...current, { ...saved, previewUrl }]);
  };

  // What was uploaded before one failed stays.
  const addAll = async (chosen: readonly File[]): Promise<void> => {
    onUploading?.(true);
    try {
      for (const [index, file] of chosen.entries()) {
        setProgress(t('uploading', { current: index + 1, total: chosen.length }));
        await add(file);
      }
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      onUploading?.(false);
      setProgress(undefined);
    }
  };

  return (
    <div className="evidence-uploader">
      <div className="evidence-head">
        <strong>{t('photos')}</strong>
        <span className={photos >= minPhotos ? 'is-ok' : ''}>
          {minPhotos === USUAL_MIN_PHOTOS
            ? t('photoCount', { count: photos })
            : `${String(photos)} / ${String(minPhotos)}`}
        </span>
      </div>
      <p className="evidence-hint">{t(takesVideo(purpose) ? 'photosHintVideo' : 'photosHint')}</p>
      <ul className="evidence-grid">
        {files.map(({ id, name, previewUrl }) => (
          <li key={id}>
            {previewUrl === null ? (
              <span className="evidence-video">▶ {name}</span>
            ) : (
              <img src={previewUrl} alt={name} />
            )}
            <button
              type="button"
              aria-label={`${t('remove')} ${name}`}
              disabled={isDisabled}
              onClick={() => {
                if (isDisabled) return;
                onFiles((current) => current.filter((file) => file.id !== id));
              }}
            >
              ×
            </button>
          </li>
        ))}
        {files.length < MAX_FILES && (
          <li>
            <label className={`evidence-add${isAddDisabled ? ' is-disabled' : ''}`}>
              <input
                type="file"
                multiple
                accept={evidenceTypes(purpose).join(',')}
                disabled={isAddDisabled}
                onChange={({ target }) => {
                  const chosen = [...(target.files ?? [])].slice(0, MAX_FILES - files.length);
                  target.value = '';
                  if (isAddDisabled || chosen.length === 0) return;
                  void addAll(chosen);
                }}
              />
              <span aria-hidden="true">+</span>
              <small>{progress ?? t('add')}</small>
            </label>
          </li>
        )}
      </ul>
    </div>
  );
};
