'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button, type IAddressDraft } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { toDelivery } from '@/features/delivery/areas';
import { DeliveryAddressPickerIsland } from '@/features/delivery/islands/delivery-address-picker.island';
import { Notice } from '@/features/session/components/notice';
import { TextField } from '@/features/session/components/text-field';
import { PHONE_PATTERN } from '@/features/session/fields';
import type { AnswerOf } from '@/lib/api-answer';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { useAccountProblem } from '../use-account-problem';

export type SavedAddress = AnswerOf<'/api/v1/addresses'>[number];

const LABEL_MAX = 80;
const LINE_MAX = 255;
const STREET_MIN = 4;
const PLACE_FIELDS = ['address', 'ward', 'district', 'city'] as const;

interface IAddressValues {
  readonly label: string;
  readonly recipientName: string;
  readonly phone: string;
  readonly address: string;
  readonly ward: string;
  readonly district: string;
  readonly city: string;
  readonly note: string;
  /** Instead of the four lines of the place, where the carriers know the areas. */
  readonly delivery: IAddressDraft;
}

const valuesOf = (saved: SavedAddress | undefined): IAddressValues => ({
  label: saved?.label ?? '',
  recipientName: saved?.shipping.recipientName ?? '',
  phone: saved?.shipping.phone ?? '',
  address: saved?.shipping.address ?? '',
  ward: saved?.shipping.ward ?? '',
  district: saved?.shipping.district ?? '',
  city: saved?.shipping.city ?? '',
  note: saved?.shipping.note ?? '',
  delivery: saved?.delivery ?? {
    street: saved?.shipping.address,
    communeName: saved?.shipping.ward ?? undefined,
    districtName: saved?.shipping.district ?? undefined,
    provinceName: saved?.shipping.city,
  },
});

const placeText = (place: Pick<IAddressValues, (typeof PLACE_FIELDS)[number]>): string =>
  PLACE_FIELDS.map((field) => place[field])
    .filter(Boolean)
    .join(', ');

/** What the server gets of the place: the areas chosen from the lists, or the lines as they were typed. */
const placeOf = (values: IAddressValues, hasAreas: boolean, saved: SavedAddress | undefined) => {
  const typed = { address: values.address, ward: values.ward, district: values.district, city: values.city };
  if (hasAreas) {
    const delivery = toDelivery(values.delivery);
    if (!delivery) return { lines: typed, delivery };
    const { street: address, communeName: ward, districtName: district, provinceName: city } = delivery;
    return { lines: { address, ward, district, city }, delivery };
  }
  // Areas chosen before stay while the place is the same; a typed place has none.
  const isSamePlace = placeText(typed) === placeText(valuesOf(saved));
  return { lines: typed, delivery: isSamePlace ? (saved?.delivery ?? null) : null };
};

export interface IAddressFormIslandProps {
  /** Whether the server has the lists of areas; without them the customer types the names. */
  readonly hasAreas: boolean;
  readonly saved?: SavedAddress | undefined;
  readonly onSaved: (address: SavedAddress) => Promise<void> | void;
  /** Without it the form is part of the page and cannot be left. */
  readonly onCancel?: () => void;
}

export const AddressFormIsland = ({ hasAreas, saved, onSaved, onCancel }: IAddressFormIslandProps) => {
  const t = useTranslations('addresses');
  const tPicker = useTranslations('addressPicker');
  const problemText = useAccountProblem();
  const [problem, setProblem] = useState<string>();
  const request = useRef<{ readonly content: string; readonly key: string }>(undefined);

  const schema = useMemo(() => {
    const typed = z.string().trim();
    const rules = hasAreas
      ? { address: typed, ward: typed, city: typed }
      : {
          address: typed.min(STREET_MIN, t('streetShort')),
          ward: typed.min(1, t('wardMissing')),
          city: typed.min(1, t('cityMissing')),
        };
    return z.object({
      label: z.string().trim(),
      recipientName: z.string().trim().min(1, t('recipientMissing')),
      phone: z.string().trim().regex(PHONE_PATTERN, t('phoneInvalid')),
      ...rules,
      district: typed,
      note: typed,
      delivery: z.custom<IAddressDraft>(
        (draft) => !hasAreas || toDelivery(draft as IAddressDraft) !== null,
        tPicker('incomplete'),
      ),
    });
  }, [t, tPicker, hasAreas]);
  const { control, handleSubmit, formState } = useForm<IAddressValues>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(saved),
  });

  const save = async (values: IAddressValues): Promise<void> => {
    const { label, recipientName, phone, note } = values;
    const { lines, delivery } = placeOf(values, hasAreas, saved);
    const body = {
      label: label || placeText(lines).slice(0, LABEL_MAX),
      shipping: { recipientName, phone, note, ...lines },
      delivery,
    };
    const content = JSON.stringify(body);
    // The same address sent again, after an answer got lost, is saved once.
    if (request.current?.content !== content) request.current = { content, key: crypto.randomUUID() };

    setProblem(undefined);
    try {
      const address = await answerOf<SavedAddress>(
        saved
          ? visitorApi().PUT('/api/v1/addresses/{addressId}', {
              params: { path: { addressId: saved.id } },
              body: { ...body, expectedVersion: saved.version },
            })
          : visitorApi().POST('/api/v1/addresses', { body: { ...body, requestKey: request.current.key } }),
      );
      await onSaved(address);
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        void handleSubmit(save)(event);
      }}
    >
      <TextField control={control} name="label" label={t('label')} hint={t('labelHint')} maxLength={LABEL_MAX} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <TextField
          control={control}
          name="recipientName"
          label={t('recipientName')}
          autoComplete="name"
          maxLength={LINE_MAX}
          required
        />
        <TextField control={control} name="phone" label={t('phone')} type="tel" autoComplete="tel" required />
      </div>
      {hasAreas ? (
        <Controller
          control={control}
          name="delivery"
          render={({ field, fieldState }) => (
            <DeliveryAddressPickerIsland
              value={field.value}
              onChange={field.onChange}
              errorMessage={fieldState.error?.message}
            />
          )}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <TextField
            control={control}
            name="address"
            label={t('street')}
            autoComplete="address-line1"
            maxLength={LINE_MAX}
            fieldClassName="sm:col-span-2"
            required
          />
          <TextField
            control={control}
            name="ward"
            label={t('ward')}
            autoComplete="address-level3"
            maxLength={LINE_MAX}
            required
          />
          <TextField
            control={control}
            name="district"
            label={t('district')}
            autoComplete="address-level2"
            maxLength={LINE_MAX}
            placeholder={t('optional')}
          />
          <TextField
            control={control}
            name="city"
            label={t('city')}
            autoComplete="address-level1"
            maxLength={LINE_MAX}
            required
          />
        </div>
      )}
      <TextField
        control={control}
        name="note"
        label={t('deliveryNote')}
        maxLength={LINE_MAX}
        placeholder={t('optional')}
      />
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <div className="flex justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
        ) : null}
        <Button type="submit" isLoading={formState.isSubmitting}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
};
