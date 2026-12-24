'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
});

const placeText = (values: IAddressValues): string =>
  PLACE_FIELDS.map((field) => values[field])
    .filter(Boolean)
    .join(', ');

export interface IAddressFormIslandProps {
  readonly saved?: SavedAddress | undefined;
  readonly onSaved: () => Promise<void>;
  readonly onCancel: () => void;
}

export const AddressFormIsland = ({ saved, onSaved, onCancel }: IAddressFormIslandProps) => {
  const t = useTranslations('addresses');
  const problemText = useAccountProblem();
  const [problem, setProblem] = useState<string>();
  const request = useRef<{ readonly content: string; readonly key: string }>(undefined);
  const before = valuesOf(saved);

  const schema = useMemo(
    () =>
      z.object({
        label: z.string().trim(),
        recipientName: z.string().trim().min(1, t('recipientMissing')),
        phone: z.string().trim().regex(PHONE_PATTERN, t('phoneInvalid')),
        address: z.string().trim().min(STREET_MIN, t('streetShort')),
        ward: z.string().trim().min(1, t('wardMissing')),
        district: z.string().trim(),
        city: z.string().trim().min(1, t('cityMissing')),
        note: z.string().trim(),
      }),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<IAddressValues>({
    resolver: zodResolver(schema),
    defaultValues: before,
  });

  const save = async (values: IAddressValues): Promise<void> => {
    const { label, ...shipping } = values;
    // The areas chosen at checkout stay while the place is the same; a typed place has none.
    const isSamePlace = placeText(values) === placeText(before);
    const body = {
      label: label || placeText(values).slice(0, LABEL_MAX),
      shipping,
      delivery: isSamePlace ? (saved?.delivery ?? null) : null,
    };
    const content = JSON.stringify(body);
    // The same address sent again, after an answer got lost, is saved once.
    if (request.current?.content !== content) request.current = { content, key: crypto.randomUUID() };

    setProblem(undefined);
    try {
      await answerOf(
        saved
          ? visitorApi().PUT('/api/v1/addresses/{addressId}', {
              params: { path: { addressId: saved.id } },
              body: { ...body, expectedVersion: saved.version },
            })
          : visitorApi().POST('/api/v1/addresses', { body: { ...body, requestKey: request.current.key } }),
      );
      await onSaved();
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
        <TextField
          control={control}
          name="note"
          label={t('deliveryNote')}
          maxLength={LINE_MAX}
          placeholder={t('optional')}
        />
      </div>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button type="submit" isLoading={formState.isSubmitting}>
          {t('save')}
        </Button>
      </div>
    </form>
  );
};
