'use client';

import { Checkbox, FormField, Icon, IconButton, Image, Spinner } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { Notice } from '@/features/session/components/notice';
import { type ListingPhoto, MAX_PHOTOS, PHOTO_TYPES, uploadPhotos } from '../listing';

export interface IListingPhotosIslandProps {
  readonly photos: readonly ListingPhoto[];
  readonly onChange: (next: (current: readonly ListingPhoto[]) => readonly ListingPhoto[]) => void;
}

/** The pictures everybody will see. The first one is the cover. */
export const ListingPhotosIsland = ({ photos, onChange }: IListingPhotosIslandProps) => {
  const t = useTranslations('partnerListings');
  const { isSending: isUploading, problem, send } = useSending();
  const [isAgreed, setIsAgreed] = useState(false);

  const add = (files: readonly File[]): Promise<void> =>
    send(async () => {
      const saved = await uploadPhotos(files.slice(0, MAX_PHOTOS - photos.length));
      onChange((current) => [...current, ...saved.filter(({ id }) => current.every((photo) => photo.id !== id))]);
    });

  return (
    <div className="space-y-4">
      <Checkbox
        checked={isAgreed}
        onCheckedChange={(checked) => {
          setIsAgreed(checked === true);
        }}
        label={t('photoConsent')}
      />
      <FormField label={t('photos')} hint={t('photoNote')} isRequired>
        {({ id, 'aria-describedby': describedBy }) => (
          <input
            id={id}
            aria-describedby={describedBy}
            type="file"
            multiple
            accept={PHOTO_TYPES}
            disabled={!isAgreed || isUploading || photos.length >= MAX_PHOTOS}
            className="block min-h-11 w-full min-w-0 text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-ivory-line file:bg-paper file:px-4 file:text-sm file:font-semibold file:text-ink disabled:opacity-60"
            onChange={(event) => {
              const input = event.target;
              const files = [...(input.files ?? [])];
              if (files.length > 0)
                void add(files).finally(() => {
                  // The same files can be chosen again.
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
      {photos.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map(({ id, url, originalName }, index) => (
            <li key={id} className="relative overflow-hidden rounded-card border border-ivory-line bg-paper">
              <span className="relative block aspect-square">
                <Image src={url} alt={originalName} fit="contain" isFill sizes="200px" className="p-1" />
              </span>
              {index === 0 ? (
                <span className="absolute bottom-0 left-0 rounded-tr-control bg-navy-950 px-2 py-1 text-xs font-semibold text-white">
                  {t('cover')}
                </span>
              ) : null}
              <IconButton
                type="button"
                variant="secondary"
                className="absolute top-1 right-1"
                aria-label={t('removePhoto', { name: originalName })}
                onClick={() => {
                  onChange((current) => current.filter((photo) => photo.id !== id));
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
