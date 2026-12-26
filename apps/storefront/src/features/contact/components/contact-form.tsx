'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod/mini';
import { SuccessSignal } from '@/components/feedback/success-signal';
import { fieldAttributes, TextField } from '@/components/forms/text-field';
import { useToast } from '@/components/feedback/toast';
import { useSending } from '@/features/session/hooks/use-sending';
import { useSession } from '@/features/session/components/session-provider';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { emailField, textField } from '@/lib/utils/form-fields';

const TOPICS = ['topicAdviceTitle', 'topicOrderTitle', 'topicServiceTitle', 'topicPartnerTitle', 'topicOther'] as const;
type Topic = (typeof TOPICS)[number];

const MESSAGE_MIN = 10;
/** The limit of the server, with the topic at the start of the message. */
const MESSAGE_MAX = 2000;
const EMPTY = { name: '', email: '', phone: '', company: '', message: '' };

const TopicPicker = ({ topic, onChange }: { readonly topic: Topic; readonly onChange: (topic: Topic) => void }) => {
  const t = useTranslations('contactHub');
  return (
    <fieldset className="ch-topic-picker">
      <legend>{t('formTopic')}</legend>
      <div>
        {TOPICS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={topic === value}
            onClick={() => {
              onChange(value);
            }}
          >
            {t(value)}
          </button>
        ))}
      </div>
    </fieldset>
  );
};

const SentNote = ({ onAgain }: { readonly onAgain: () => void }) => {
  const t = useTranslations('studioContent');
  return (
    <div className="py-10 text-center">
      <SuccessSignal />
      <h3 className="mb-2 mt-4 text-xl font-bold text-slate-900" role="status">
        {t('thanks')}
      </h3>
      <p className="mb-6 text-sm text-slate-500">{t('reply')}</p>
      <button type="button" onClick={onAgain} className="ch-submit">
        {t('sendAnother')}
      </button>
    </div>
  );
};

/** A form that starts with what the account knows; the account may arrive after the visitor began to write. */
const useContactForm = () => {
  const t = useTranslations('studioContent');
  const { account } = useSession();
  const schema = useMemo(
    () =>
      z.object({
        name: textField(1, t('nameError')),
        email: emailField(t('emailError')),
        phone: z.string().check(z.trim()),
        company: z.string().check(z.trim()),
        message: textField(MESSAGE_MIN, t('messageError', { count: MESSAGE_MIN })),
      }),
    [t],
  );
  const form = useForm({ resolver: zodResolver(schema), shouldFocusError: false, defaultValues: EMPTY });
  const { getValues, setValue } = form;

  useEffect(() => {
    if (!account) return;
    const known = {
      name: `${account.lastName} ${account.firstName}`.trim(),
      email: account.email,
      phone: account.phone ?? '',
    };
    for (const key of ['name', 'email', 'phone'] as const) if (getValues(key) === '') setValue(key, known[key]);
  }, [account, getValues, setValue]);

  return form;
};

export const ContactForm = () => {
  const t = useTranslations('studioContent');
  const tContact = useTranslations('contactHub');
  const [topic, setTopic] = useState<Topic>('topicAdviceTitle');
  const [isSent, setIsSent] = useState(false);
  const { notify } = useToast();
  const { isSending, send } = useSending();
  const { register, handleSubmit, reset, formState } = useContactForm();
  const { errors } = formState;
  // Staff read the topic at the start of the message.
  const topicPrefix = `[${tContact(topic)}] `;

  if (isSent)
    return (
      <SentNote
        onAgain={() => {
          setIsSent(false);
        }}
      />
    );

  const submit = handleSubmit(async (values) => {
    const body = { ...values, message: `${topicPrefix}${values.message}` };
    if (!(await send(() => answerOf(visitorApi().POST('/api/v1/contact', { body }))))) return;
    notify({ tone: 'success', title: tContact('sent') });
    setIsSent(true);
    reset(EMPTY);
  });

  return (
    <form
      method="post"
      onSubmit={(event) => {
        void submit(event);
      }}
      className="ch-form"
      noValidate
    >
      <TopicPicker topic={topic} onChange={setTopic} />
      <TextField {...register('name')} label={t('name')} autoComplete="name" error={errors.name?.message} />
      <TextField {...register('email')} label="Email" type="email" autoComplete="email" error={errors.email?.message} />
      <TextField {...register('phone')} label={t('phone')} type="tel" placeholder={t('optional')} autoComplete="tel" />
      <TextField
        {...register('company')}
        label={t('company')}
        placeholder={t('optional')}
        autoComplete="organization"
      />
      <div className="ch-form-wide">
        <label htmlFor="message" className="mb-1.5 block text-sm font-semibold text-slate-800">
          {t('message')}
        </label>
        <textarea
          {...register('message')}
          id="message"
          rows={5}
          maxLength={MESSAGE_MAX - topicPrefix.length}
          className={`${fieldAttributes('message', { error: errors.message?.message }).className} text-sm leading-relaxed`}
          placeholder={tContact('messagePlaceholder')}
          aria-invalid={errors.message ? true : undefined}
        />
        {errors.message ? <p className="mt-1 text-xs text-rose-600">{errors.message.message}</p> : null}
      </div>
      <button type="submit" disabled={isSending} className="ch-submit ch-form-wide">
        {isSending ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            <span>{t('sending')}</span>
          </>
        ) : (
          <span>{t('send')}</span>
        )}
      </button>
      <p className="ch-privacy ch-form-wide">{tContact('privacy')}</p>
    </form>
  );
};
