'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, ControlledFormField, Icon, Input, PhoneInput, Textarea } from '@mu/ui';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { CONTACT, isShopOpen, messengerWithText } from '@/lib/contact';
import { CONTACT_TOPIC_KEYS, type ContactTopicKey } from '../data';

export interface IContactFormLabels {
  readonly openNow: string;
  readonly closedNow: string;
  readonly openHours: string;
  readonly formTitle: string;
  readonly formIntro: string;
  readonly formTopic: string;
  readonly topicLabels: Readonly<Record<ContactTopicKey, string>>;
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly company: string;
  readonly optional: string;
  readonly message: string;
  readonly messagePlaceholder: string;
  readonly send: string;
  readonly privacy: string;
  readonly ready: string;
  readonly readyHint: string;
  readonly viaMessenger: string;
  readonly viaEmail: string;
  readonly sendAnother: string;
  readonly nameError: string;
  readonly emailError: string;
  readonly messageError: string;
}

export interface IContactFormIslandProps {
  readonly labels: IContactFormLabels;
}

interface IContactFormValues {
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly company: string;
  readonly message: string;
}

export const ShopStatusBadgeIsland = ({
  openNowLabel,
  closedNowLabel,
  hoursLabel,
}: {
  readonly openNowLabel: string;
  readonly closedNowLabel: string;
  readonly hoursLabel: string;
}) => {
  const [isOpenNow, setIsOpenNow] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const sync = (): void => {
      setIsOpenNow(isShopOpen());
    };
    sync();
    const timer = window.setInterval(sync, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {isOpenNow !== undefined ? (
        <Badge tone={isOpenNow ? 'success' : 'warning'} appearance="soft" hasDot>
          {isOpenNow ? openNowLabel : closedNowLabel}
        </Badge>
      ) : null}
      <span className="inline-flex items-center gap-1.5 text-sm text-navy-300">
        <Icon name="clock" size={15} />
        <span>{hoursLabel}</span>
      </span>
    </div>
  );
};

const emailWithText = (subject: string, text: string): string =>
  `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

export const ContactFormIsland = ({ labels }: IContactFormIslandProps) => {
  const [selectedTopic, setSelectedTopic] = useState<ContactTopicKey>('topicAdviceTitle');
  const [readyMessage, setReadyMessage] = useState<string | undefined>(undefined);

  const schema = z.object({
    name: z.string().trim().min(1, labels.nameError),
    email: z.email(labels.emailError),
    phone: z.string().trim(),
    company: z.string().trim(),
    message: z.string().trim().min(10, labels.messageError).max(1900),
  });

  const { control, handleSubmit, reset } = useForm<IContactFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      company: '',
      message: '',
    },
  });

  // The new server has no contact messages yet, so the visitor sends the text in a channel the shop reads.
  const handleValidSubmit = ({ name, email, phone, company, message }: IContactFormValues): void => {
    const sender = [name, company, phone, email].filter(Boolean).join(' · ');
    setReadyMessage(`[${labels.topicLabels[selectedTopic]}] ${message}\n${sender}`);
  };

  return (
    <section
      className="rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm sm:p-8"
      aria-labelledby="contact-form-heading"
    >
      <h2 id="contact-form-heading" className="text-title-sm font-semibold text-navy-950">
        {labels.formTitle}
      </h2>
      <p className="mt-2 text-sm text-muted">{labels.formIntro}</p>

      {readyMessage !== undefined ? (
        <div className="mt-6 rounded-card border border-brand/25 bg-brand-soft/60 p-6 text-center" role="status">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand text-brand-ink">
            <Icon name="check" size={22} />
          </span>
          <h3 className="mt-4 text-title-xsm font-semibold text-navy-950">{labels.ready}</h3>
          <p className="mt-2 text-sm text-muted">{labels.readyHint}</p>
          <p className="mt-4 rounded-control bg-surface p-4 text-left text-sm whitespace-pre-line text-ink">
            {readyMessage}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild variant="primary">
              <a href={messengerWithText(readyMessage)} target="_blank" rel="noopener noreferrer">
                {labels.viaMessenger}
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a href={emailWithText(labels.topicLabels[selectedTopic], readyMessage)}>{labels.viaEmail}</a>
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setReadyMessage(undefined);
                reset();
              }}
            >
              {labels.sendAnother}
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            void handleSubmit(handleValidSubmit)(event);
          }}
          noValidate
          className="mt-6 space-y-5"
        >
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">{labels.formTopic}</legend>
            <div className="flex flex-wrap gap-2">
              {CONTACT_TOPIC_KEYS.map((topicKey) => {
                const isSelected = selectedTopic === topicKey;
                return (
                  <button
                    key={topicKey}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedTopic(topicKey);
                    }}
                    className={`inline-flex min-h-11 cursor-pointer items-center rounded-control border px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      isSelected
                        ? 'border-navy-950 bg-navy-950 text-white'
                        : 'border-ivory-line bg-paper/60 text-ink hover:border-brand'
                    }`}
                  >
                    {labels.topicLabels[topicKey]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ControlledFormField
              control={control}
              name="name"
              label={labels.name}
              isRequired
              render={({ field, controlAttrs }) => (
                <Input
                  id={controlAttrs.id}
                  name={field.name}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  autoComplete="name"
                  hasError={controlAttrs.hasError}
                  aria-describedby={controlAttrs['aria-describedby']}
                />
              )}
            />

            <ControlledFormField
              control={control}
              name="email"
              label={labels.email}
              isRequired
              render={({ field, controlAttrs }) => (
                <Input
                  id={controlAttrs.id}
                  name={field.name}
                  type="email"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  autoComplete="email"
                  hasError={controlAttrs.hasError}
                  aria-describedby={controlAttrs['aria-describedby']}
                />
              )}
            />

            <ControlledFormField
              control={control}
              name="phone"
              label={labels.phone}
              render={({ field, controlAttrs }) => (
                <PhoneInput
                  id={controlAttrs.id}
                  name={field.name}
                  value={field.value}
                  placeholder={labels.optional}
                  hasError={controlAttrs.hasError}
                  aria-describedby={controlAttrs['aria-describedby']}
                  onValueChange={(normalized) => {
                    field.onChange(normalized);
                  }}
                />
              )}
            />

            <ControlledFormField
              control={control}
              name="company"
              label={labels.company}
              render={({ field, controlAttrs }) => (
                <Input
                  id={controlAttrs.id}
                  name={field.name}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  placeholder={labels.optional}
                  autoComplete="organization"
                  hasError={controlAttrs.hasError}
                  aria-describedby={controlAttrs['aria-describedby']}
                />
              )}
            />
          </div>

          <ControlledFormField
            control={control}
            name="message"
            label={labels.message}
            isRequired
            render={({ field, controlAttrs }) => (
              <Textarea
                id={controlAttrs.id}
                name={field.name}
                rows={5}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                placeholder={labels.messagePlaceholder}
                hasError={controlAttrs.hasError}
                aria-describedby={controlAttrs['aria-describedby']}
              />
            )}
          />

          <Button type="submit" variant="primary" isFullWidth>
            {labels.send}
          </Button>
          <p className="text-xs text-muted">{labels.privacy}</p>
        </form>
      )}
    </section>
  );
};
