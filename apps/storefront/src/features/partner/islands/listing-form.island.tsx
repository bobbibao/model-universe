'use client';

import { useTranslations } from 'next-intl';
import { type ChangeEvent, type SyntheticEvent, useState } from 'react';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { ASSEMBLY_STATES } from '@/features/catalog/search';
import type { AnswerOf } from '@/lib/api-answer';
import { useShopFormat } from '@/lib/use-shop-format';
import { linesOf, type Listing, type ListingContent, MAX_PHOTOS, PHOTO_TYPES, uploadPhotos } from '../listing';

const TEXT_FIELDS = ['name', 'brandName', 'modelCode', 'scale', 'boxCondition'] as const;
const CONDITIONS = ['new', 'preowned'] as const;
const LONG_FIELDS = ['description', 'includedAccessories', 'defects'] as const;
const TEXT_MAX = 255;
const LONG_MAX = 5000;
const NUMBER_FIELDS = [
  { name: 'priceVnd', max: 2_147_483_647 },
  { name: 'stock', max: 100_000 },
  { name: 'dispatchDays', max: 30 },
] as const;

type Category = AnswerOf<'/api/v1/categories'>[number];

interface IListingFieldsProps {
  readonly listing: Listing | null;
  readonly categories: readonly Category[];
}

const Choices = ({ listing, categories }: IListingFieldsProps) => {
  const t = useTranslations('partnerListings');
  return (
    <>
      <label className="mu-field">
        {t('fields.categoryId')}
        <select name="categoryId" required defaultValue={listing?.categoryId ?? ''}>
          <option value="">{t('choose')}</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="mu-field">
        {t('fields.condition')}
        <select name="condition" required defaultValue={listing?.condition ?? 'new'}>
          {CONDITIONS.map((value) => (
            <option key={value} value={value}>
              {t(`conditions.${value}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="mu-field">
        {t('fields.assemblyState')}
        <select name="assemblyState" required defaultValue={listing?.assemblyState ?? 'unassembled'}>
          {ASSEMBLY_STATES.map((value) => (
            <option key={value} value={value}>
              {t(`states.${value}`)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
};

const Fields = ({ listing, categories }: IListingFieldsProps) => {
  const t = useTranslations('partnerListings');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {TEXT_FIELDS.map((key) => (
        <label key={key} className="mu-field">
          {t(`fields.${key}`)}
          <input name={key} required={key !== 'scale'} maxLength={TEXT_MAX} defaultValue={listing?.[key] ?? ''} />
        </label>
      ))}
      <Choices listing={listing} categories={categories} />
      {NUMBER_FIELDS.map(({ name, max }) => (
        // Something can be sold while the form is open: the field then starts again from the new number.
        <label key={name === 'stock' ? `stock-${String(listing?.stock)}` : name} className="mu-field">
          {t(`fields.${name}`)}
          <input
            name={name}
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            max={max}
            required
            defaultValue={listing?.[name] ?? ''}
          />
        </label>
      ))}
    </div>
  );
};

interface IPhotosProps {
  readonly photos: Listing['photos'];
  readonly isBusy: boolean;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onRemove: (id: number) => void;
}

const Photos = ({ photos, isBusy, onFiles, onRemove }: IPhotosProps) => {
  const t = useTranslations('partnerListings');
  const tCommon = useTranslations('common');
  const [isPublic, setIsPublic] = useState(false);
  const choose = ({ target }: ChangeEvent<HTMLInputElement>): void => {
    const files = [...(target.files ?? [])].slice(0, MAX_PHOTOS - photos.length);
    target.value = '';
    if (files.length > 0) onFiles(files);
  };
  return (
    <>
      <p className="mu-note">{t('photoNote')}</p>
      <label className="flex gap-3">
        <input
          type="checkbox"
          checked={isPublic}
          onChange={({ target }) => {
            setIsPublic(target.checked);
          }}
        />
        {t('photoConsent')}
      </label>
      <label className="mu-field">
        {t('photos')}
        <input
          type="file"
          accept={PHOTO_TYPES}
          multiple
          disabled={isBusy || !isPublic || photos.length >= MAX_PHOTOS}
          onChange={choose}
        />
      </label>
      <ul className="space-y-2">
        {photos.map(({ id, url, originalName }, index) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2">
            <a className="break-all underline" href={url} target="_blank" rel="noreferrer">
              {index + 1}. {originalName}
            </a>
            <button
              type="button"
              className="underline max-[640px]:min-h-11 max-[640px]:px-2"
              disabled={isBusy}
              onClick={() => {
                onRemove(id);
              }}
            >
              {tCommon('remove')}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
};

const contentOf = (form: FormData, listing: Listing | null, photoIds: number[]): ListingContent => {
  const text = (name: string): string => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  return {
    // Fields of the listing this form does not show stay as they are.
    ...{ descriptionEn: listing?.descriptionEn ?? null, descriptionVi: listing?.descriptionVi ?? null },
    ...{ weight: listing?.weight ?? null, dimensions: listing?.dimensions ?? null },
    ...{ name: text('name'), brandName: text('brandName'), modelCode: text('modelCode'), scale: text('scale') },
    ...{ boxCondition: text('boxCondition'), description: text('description') },
    condition: text('condition') === 'preowned' ? 'preowned' : 'new',
    assemblyState: ASSEMBLY_STATES.find((state) => state === text('assemblyState')) ?? 'unassembled',
    ...{ priceVnd: Number(text('priceVnd')), stock: Number(text('stock')), categoryId: Number(text('categoryId')) },
    dispatchDays: Number(text('dispatchDays')),
    ...{ includedAccessories: linesOf(text('includedAccessories')), defects: linesOf(text('defects')) },
    ...{ photoIds, conditionConfirmed: true },
  };
};

export interface IListingFormIslandProps extends IListingFieldsProps {
  /** The value of one listing the shop allows this seller. */
  readonly maxValueVnd: number | null;
  readonly isBusy: boolean;
  readonly onSend: (content: ListingContent) => void;
}

/** What is for sale, in what condition, and what is missing. An admin reads it before anybody else does. */
export const ListingFormIsland = ({
  listing,
  categories,
  maxValueVnd,
  isBusy: isSending,
  onSend,
}: IListingFormIslandProps) => {
  const t = useTranslations('partnerListings');
  const { money } = useShopFormat();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [photos, setPhotos] = useState(listing?.photos ?? []);
  const [isUploading, setIsUploading] = useState(false);
  const isBusy = isSending || isUploading;

  const upload = async (files: readonly File[]): Promise<void> => {
    setIsUploading(true);
    try {
      const saved = await uploadPhotos(files);
      // The same picture sent twice is one photo.
      setPhotos((current) => [...current, ...saved.filter(({ id }) => current.every((photo) => photo.id !== id))]);
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsUploading(false);
    }
  };
  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const photoIds = photos.map(({ id }) => id);
    onSend(contentOf(new FormData(event.currentTarget), listing, photoIds));
  };

  return (
    <form className="mu-panel space-y-5 p-6" onSubmit={submit} aria-label={t('listingForm')}>
      <h2 className="mu-heading text-2xl">{t(listing ? 'edit' : 'create')}</h2>
      <Fields listing={listing} categories={categories} />
      {maxValueVnd ? <p className="mu-note">{t('valueLimit', { value: money(maxValueVnd) })}</p> : null}
      {LONG_FIELDS.map((key) => (
        <label key={key} className="mu-field">
          {t(`fields.${key}`)}
          <textarea
            name={key}
            required={key === 'description'}
            maxLength={LONG_MAX}
            defaultValue={key === 'description' ? listing?.description : listing?.[key].join('\n')}
          />
        </label>
      ))}
      <Photos
        photos={photos}
        isBusy={isBusy}
        onFiles={(files) => void upload(files)}
        onRemove={(id) => {
          setPhotos((current) => current.filter((photo) => photo.id !== id));
        }}
      />
      <label className="flex gap-3">
        <input name="conditionConfirmed" type="checkbox" required />
        {t('conditionConsent')}
      </label>
      <button type="submit" className="mu-button" disabled={isBusy || photos.length === 0}>
        {t('save')}
      </button>
    </form>
  );
};
