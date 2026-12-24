'use client';

import { FormField, Icon, IconButton, Spinner } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Notice } from '@/features/session/components/notice';
import { evidenceTypes, isVideo } from '../evidence';
import type { Evidence } from '../use-evidence';

const MAX_FILES = 12;

export interface IEvidenceFieldProps {
  readonly evidence: Evidence;
  readonly label: string;
  readonly hint: string;
  readonly isRequired?: boolean;
  readonly maxFiles?: number;
}

/** Photos, and videos where the shop takes them, one after the other. */
export const EvidenceField = ({
  evidence,
  label,
  hint,
  isRequired = false,
  maxFiles = MAX_FILES,
}: IEvidenceFieldProps) => {
  const t = useTranslations('requests');
  const { purpose, files, isUploading, problem, add, remove } = evidence;

  return (
    <div className="space-y-3">
      <FormField label={label} hint={hint} isRequired={isRequired}>
        {({ id, 'aria-describedby': describedBy }) => (
          <input
            id={id}
            aria-describedby={describedBy}
            type="file"
            accept={evidenceTypes(purpose).join(',')}
            disabled={isUploading || files.length >= maxFiles}
            className="block min-h-11 w-full min-w-0 text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-ivory-line file:bg-paper file:px-4 file:text-sm file:font-semibold file:text-ink disabled:opacity-60"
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
        )}
      </FormField>
      {isUploading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          <Spinner size="sm" />
          {t('uploading')}
        </p>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      {files.length > 0 ? (
        <ul className="divide-y divide-ivory-line rounded-card border border-ivory-line">
          {files.map(({ id, name, mimeType }) => (
            <li key={id} className="flex items-center gap-3 py-1 pr-1 pl-4 text-sm">
              <span className="min-w-0 grow wrap-anywhere text-ink">{name}</span>
              <span className="shrink-0 text-muted">{t(isVideo(mimeType) ? 'video' : 'photo')}</span>
              <IconButton
                type="button"
                variant="ghost"
                aria-label={t('removeFile', { name })}
                onClick={() => {
                  remove(id);
                }}
              >
                <Icon name="close" size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
