'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { TextAreaField } from '@/components/text-field';
import { useSending } from '@/features/account/use-sending';
import { Notice } from '@/features/session/components/notice';
import { TextField } from '@/features/session/components/text-field';
import { useSession } from '@/features/session/islands/session-provider.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ActionOf } from '../assistant';

const MESSAGE_MIN = 10;
const MESSAGE_MAX = 2000;

export interface IContactActionIslandProps {
  readonly action: ActionOf<'contact'>;
  readonly onDone: (text: string) => void;
}

/** The message to the shop as the assistant wrote it down, to be changed and sent. */
export const ContactActionIsland = ({ action, onDone }: IContactActionIslandProps) => {
  const t = useTranslations('assistant');
  const tAction = useTranslations('assistantActions');
  const tForm = useTranslations('studioContent');
  const { account } = useSession();
  const { problem, send } = useSending();
  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(1, tForm('nameError')),
        email: z.email(tForm('emailError')),
        phone: z.string().trim(),
        company: z.string().trim(),
        message: z
          .string()
          .trim()
          .min(MESSAGE_MIN, tForm('messageError', { count: MESSAGE_MIN })),
      }),
    [tForm],
  );
  type ContactValues = z.input<typeof schema>;
  const { control, handleSubmit, formState } = useForm<ContactValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: action.name ?? (account ? `${account.lastName} ${account.firstName}`.trim() : ''),
      email: action.email ?? account?.email ?? '',
      phone: action.phone ?? account?.phone ?? '',
      company: action.company ?? '',
      message: action.message ?? '',
    },
  });
  const submit = (body: ContactValues): Promise<void> =>
    send(async () => {
      await answerOf(visitorApi().POST('/api/v1/contact', { body }));
      onDone(t('done.contactSent'));
    });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        void handleSubmit(submit)(event);
      }}
    >
      <TextField control={control} name="name" label={tAction('name')} autoComplete="name" required />
      <TextField control={control} name="email" type="email" label={tAction('email')} autoComplete="email" required />
      <TextField control={control} name="phone" type="tel" label={tAction('phone')} autoComplete="tel" />
      <TextField control={control} name="company" label={tAction('company')} autoComplete="organization" />
      <Controller
        control={control}
        name="message"
        render={({ field, fieldState }) => (
          <TextAreaField
            {...field}
            label={tAction('message')}
            rows={4}
            maxLength={MESSAGE_MAX}
            required
            error={fieldState.error?.message}
          />
        )}
      />
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <button type="submit" className="agent-primary" disabled={formState.isSubmitting}>
        {t('actions.contact')}
      </button>
    </form>
  );
};
