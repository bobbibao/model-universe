'use client';

import { Button, Checkbox, FormField, Input, MoneyInput, Select, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { ASSEMBLY_STATES } from '@/features/catalog/search';
import { SectionCard } from '@/features/checkout/components/section-card';
import { useAsked } from '@/features/checkout/use-asked';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { linesOf, type Listing, type ListingContent } from '../listing';
import { ListingPhotosIsland } from './listing-photos.island';

const TEXT_FIELDS = ['name', 'brandName', 'modelCode', 'scale', 'boxCondition'] as const;
const LONG_FIELDS = ['description', 'includedAccessories', 'defects'] as const;
const CONDITIONS = ['new', 'preowned'] as const;
const OPTIONAL: ReadonlySet<string> = new Set(['scale', 'includedAccessories', 'defects']);
const TEXT_MAX = 255;
const LONG_MAX = 5000;
const WHOLE = /^[1-9]\d*$/;

const askCategories = () => answerOf(visitorApi().GET('/api/v1/categories'));

export interface IListingFormIslandProps {
  /** `null` for a new listing. */
  readonly listing: Listing | null;
  /** The value of one listing the shop allows this seller. */
  readonly maxValueVnd: number | null;
  readonly onSend: (content: ListingContent, expectedStock: number) => Promise<void>;
  readonly onCancel: () => void;
}

/** What is for sale, in what condition, and what is missing. An admin reads it before anybody else does. */
export const ListingFormIsland = ({ listing, maxValueVnd, onSend, onCancel }: IListingFormIslandProps) => {
  const t = useTranslations('partnerListings');
  const { money, locale } = useShopFormat();
  const { isSending, problem, setProblem, send } = useSending();
  const { answer: categories = [] } = useAsked('categories', askCategories);
  const [texts, setTexts] = useState({
    name: listing?.name ?? '',
    brandName: listing?.brandName ?? '',
    modelCode: listing?.modelCode ?? '',
    scale: listing?.scale ?? '',
    boxCondition: listing?.boxCondition ?? '',
    description: listing?.description ?? '',
    includedAccessories: listing?.includedAccessories.join('\n') ?? '',
    defects: listing?.defects.join('\n') ?? '',
    stock: String(listing?.stock ?? 1),
    dispatchDays: String(listing?.dispatchDays ?? ''),
  });
  const [priceVnd, setPriceVnd] = useState<number | null>(listing?.priceVnd ?? null);
  const [categoryId, setCategoryId] = useState<number | null>(listing?.categoryId ?? null);
  const [condition, setCondition] = useState<ListingContent['condition']>(listing?.condition ?? 'new');
  const [assemblyState, setAssemblyState] = useState<ListingContent['assemblyState']>(
    listing?.assemblyState ?? 'unassembled',
  );
  const [photos, setPhotos] = useState(listing?.photos ?? []);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [seenStock, setSeenStock] = useState(listing?.stock ?? 0);

  const write = (key: keyof typeof texts, value: string): void => {
    setTexts((current) => ({ ...current, [key]: value }));
  };

  // Something was sold while the form was open: the seller sees the new number before it can be sent.
  if (listing && listing.stock !== seenStock) {
    setSeenStock(listing.stock);
    write('stock', String(listing.stock));
  }

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const isIncomplete = [...TEXT_FIELDS, ...LONG_FIELDS].some((key) => !OPTIONAL.has(key) && texts[key].trim() === '');
    if (isIncomplete || priceVnd === null || priceVnd < 1 || categoryId === null || photos.length === 0) {
      setProblem(t('incomplete'));
      return;
    }
    if (!WHOLE.test(texts.stock.trim()) || !WHOLE.test(texts.dispatchDays.trim())) {
      setProblem(t('wholeNumbers'));
      return;
    }
    const content: ListingContent = {
      // Fields of the listing this form does not show stay as they are.
      descriptionEn: listing?.descriptionEn ?? null,
      descriptionVi: listing?.descriptionVi ?? null,
      weight: listing?.weight ?? null,
      dimensions: listing?.dimensions ?? null,
      name: texts.name.trim(),
      brandName: texts.brandName.trim(),
      modelCode: texts.modelCode.trim(),
      scale: texts.scale.trim(),
      boxCondition: texts.boxCondition.trim(),
      description: texts.description.trim(),
      includedAccessories: linesOf(texts.includedAccessories),
      defects: linesOf(texts.defects),
      stock: Number(texts.stock),
      dispatchDays: Number(texts.dispatchDays),
      priceVnd,
      categoryId,
      condition,
      assemblyState,
      photoIds: photos.map(({ id }) => id),
      conditionConfirmed: true,
    };
    await send(() => onSend(content, seenStock));
  };

  return (
    <SectionCard title={t(listing ? 'edit' : 'create')}>
      <form className="space-y-5" noValidate onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map((key) => (
            <FormField key={key} label={t(`fields.${key}`)} isRequired={!OPTIONAL.has(key)}>
              {({ hasError, ...attrs }) => (
                <Input
                  {...attrs}
                  hasError={hasError}
                  autoComplete="off"
                  maxLength={TEXT_MAX}
                  value={texts[key]}
                  onChange={(event) => {
                    write(key, event.target.value);
                  }}
                />
              )}
            </FormField>
          ))}
          <FormField label={t('fields.categoryId')} isRequired>
            {({ hasError, ...attrs }) => (
              <Select
                {...attrs}
                hasError={hasError}
                placeholder={t('choose')}
                value={categoryId === null ? '' : String(categoryId)}
                options={categories.map(({ id, name }) => ({ value: String(id), label: name }))}
                onValueChange={(value) => {
                  setCategoryId(Number(value));
                }}
              />
            )}
          </FormField>
          <FormField label={t('fields.condition')} isRequired>
            {({ hasError, ...attrs }) => (
              <Select
                {...attrs}
                hasError={hasError}
                value={condition}
                options={CONDITIONS.map((value) => ({ value, label: t(`conditions.${value}`) }))}
                onValueChange={(value) => {
                  setCondition(value === 'new' ? 'new' : 'preowned');
                }}
              />
            )}
          </FormField>
          <FormField label={t('fields.assemblyState')} isRequired>
            {({ hasError, ...attrs }) => (
              <Select
                {...attrs}
                hasError={hasError}
                value={assemblyState}
                options={ASSEMBLY_STATES.map((value) => ({ value, label: t(`states.${value}`) }))}
                onValueChange={(value) => {
                  setAssemblyState(ASSEMBLY_STATES.find((state) => state === value) ?? 'unassembled');
                }}
              />
            )}
          </FormField>
          <FormField label={t('fields.priceVnd')} isRequired>
            {({ id, 'aria-describedby': describedBy }) => (
              <MoneyInput
                id={id}
                aria-describedby={describedBy}
                locale={locale}
                valueVnd={priceVnd}
                onValueVndChange={setPriceVnd}
              />
            )}
          </FormField>
          {(['stock', 'dispatchDays'] as const).map((key) => (
            <FormField key={key} label={t(`fields.${key}`)} isRequired>
              {({ hasError, ...attrs }) => (
                <Input
                  {...attrs}
                  hasError={hasError}
                  inputMode="numeric"
                  autoComplete="off"
                  value={texts[key]}
                  onChange={(event) => {
                    write(key, event.target.value);
                  }}
                />
              )}
            </FormField>
          ))}
        </div>
        {maxValueVnd === null ? null : (
          <p className="text-sm text-muted">{t('valueLimit', { value: money(maxValueVnd) })}</p>
        )}
        {LONG_FIELDS.map((key) => (
          <FormField key={key} label={t(`fields.${key}`)} isRequired={!OPTIONAL.has(key)}>
            {({ hasError, ...attrs }) => (
              <Textarea
                {...attrs}
                hasError={hasError}
                rows={key === 'description' ? 5 : 3}
                maxLength={LONG_MAX}
                value={texts[key]}
                onChange={(event) => {
                  write(key, event.target.value);
                }}
              />
            )}
          </FormField>
        ))}
        <ListingPhotosIsland
          photos={photos}
          onChange={(next) => {
            setPhotos((current) => [...next(current)]);
          }}
        />
        <Checkbox
          checked={isConfirmed}
          onCheckedChange={(checked) => {
            setIsConfirmed(checked === true);
          }}
          label={t('conditionConsent')}
        />
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" isLoading={isSending} disabled={!isConfirmed}>
            {t('save')}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
};
