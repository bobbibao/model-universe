'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Button, ControlledFormField, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
  const { account } = useSession();
  const { problem, send } = useSending();
  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(1, t('contact.nameMissing')),
        email: z.email(t('contact.emailInvalid')),
        phone: z.string().trim(),
        company: z.string().trim(),
        message: z.string().trim().min(MESSAGE_MIN, t('contact.messageShort')),
      }),
    [t],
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
      <TextField control={control} name="name" label={t('contact.name')} autoComplete="name" required />
      <TextField control={control} name="email" type="email" label={t('contact.email')} autoComplete="email" required />
      <TextField control={control} name="phone" type="tel" label={t('contact.phone')} autoComplete="tel" />
      <TextField control={control} name="company" label={t('contact.company')} autoComplete="organization" />
      <ControlledFormField
        control={control}
        name="message"
        label={t('contact.message')}
        isRequired
        render={({ field, controlAttrs }) => <Textarea {...controlAttrs} {...field} rows={4} maxLength={MESSAGE_MAX} />}
      />
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      <Button type="submit" isLoading={formState.isSubmitting}>
        {t('actions.contact')}
      </Button>
    </form>
  );
};
