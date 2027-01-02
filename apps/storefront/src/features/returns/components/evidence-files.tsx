import { useTranslations } from 'next-intl';
import type { Evidence } from '@/features/requests/hooks/use-evidence';
import { evidenceTypes, isVideo } from '@/features/requests/utils/evidence';

const MAX_FILES = 12;

interface IEvidenceFilesProps {
  readonly evidence: Evidence;
  readonly label: string;
  readonly hint: string;
}

/** Videos and photos of what is wrong. A file goes up as soon as it is chosen. */
export const EvidenceFiles = ({ evidence, label, hint }: IEvidenceFilesProps) => {
  const t = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { purpose, files, isUploading, add, remove } = evidence;
  return (
    <>
      <label className="mu-field">
        {label}
        <input
          type="file"
          accept={evidenceTypes(purpose).join(',')}
          disabled={isUploading || files.length >= MAX_FILES}
          onChange={(event) => {
            const input = event.target;
            const file = input.files?.[0];
            if (file)
              void add(file).finally(() => {
                // The same file can be chosen again.
                input.value = '';
              });
          }}
        />
      </label>
      <p className="mu-note">{hint}</p>
      {isUploading && (
        <p className="mu-note" role="status">
          {tCommon('processing')}
        </p>
      )}
      {files.map(({ id, name, mimeType }) => (
        <p className="mu-note flex items-center gap-2" key={id}>
          <span className="min-w-0 break-all">
            {name}
            {isVideo(mimeType) ? ' · video' : ''}
          </span>
          <button
            type="button"
            className="shrink-0 underline"
            aria-label={t('removeEvidence', { name })}
            onClick={() => {
              remove(id);
            }}
          >
            {tCommon('remove')}
          </button>
        </p>
      ))}
    </>
  );
};
