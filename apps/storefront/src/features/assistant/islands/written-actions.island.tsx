'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { celebrateReward } from '@/features/loyalty/celebrate';
import { useSession } from '@/features/session/islands/session-provider.island';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ActionOf } from '../assistant';
import { ActionField, ActionForm, ActionInput, ActionText } from './action-form.island';

const LIMITS = { name: 120, email: 254, phone: 30, company: 120, title: 120, firstName: 80, lastName: 80 } as const;
const ADDRESS_MAX = 500;
const WORDS_MAX = 2000;
const MESSAGE_MIN = 10;
const STARS = [5, 4, 3, 2, 1] as const;

interface IWrittenActionProps<TKind extends 'contact' | 'review' | 'update_profile'> {
  readonly action: ActionOf<TKind>;
  readonly label: string;
  readonly onDone: (text: string) => void;
}

/** The message to the shop as the assistant wrote it down, to be changed and sent. */
export const ContactActionIsland = ({ action, label, onDone }: IWrittenActionProps<'contact'>) => {
  const t = useTranslations('assistantActions');
  const { account } = useSession();
  const [body, setBody] = useState({
    name: action.name ?? (account ? `${account.lastName} ${account.firstName}`.trim() : ''),
    email: action.email ?? account?.email ?? '',
    phone: action.phone ?? account?.phone ?? '',
    company: action.company ?? '',
    message: action.message ?? '',
  });
  const fieldOf = (key: Exclude<keyof typeof body, 'message'>) => ({
    label: t(key),
    maxLength: LIMITS[key],
    value: body[key],
    onText: (value: string) => {
      setBody({ ...body, [key]: value });
    },
  });
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        await answerOf(visitorApi().POST('/api/v1/contact', { body }));
        return { text: t('contactSent') };
      }}
    >
      <ActionInput {...fieldOf('name')} required />
      <ActionInput {...fieldOf('email')} type="email" required />
      <div className="agent-fields-row">
        <ActionInput {...fieldOf('phone')} type="tel" />
        <ActionInput {...fieldOf('company')} />
      </div>
      <ActionText
        label={t('message')}
        maxLength={WORDS_MAX}
        minLength={MESSAGE_MIN}
        required
        value={body.message}
        onText={(message) => {
          setBody({ ...body, message });
        }}
      />
    </ActionForm>
  );
};

/** A review in the customer's own words; the shop checks that the product was delivered. */
export const ReviewActionIsland = ({ action, label, onDone }: IWrittenActionProps<'review'>) => {
  const t = useTranslations('assistantActions');
  const [rating, setRating] = useState(() => STARS.find((stars) => stars === action.rating));
  const [title, setTitle] = useState(action.title ?? '');
  const [content, setContent] = useState(action.content ?? '');
  const { productId, product } = action;
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        if (rating === undefined) return { problem: t('chooseActualRating') };
        const body = { productId, rating, title, content };
        const { points, balance } = await answerOf(visitorApi().POST('/api/v1/reviews', { body }));
        const text = t('reviewPosted');
        if (points > 0) celebrateReward({ points, balance, title: text });
        return { text };
      }}
    >
      {product ? <p className="agent-action-product">{product.name}</p> : null}
      <ActionField label={t('rating')}>
        <select
          required
          value={rating ?? ''}
          onChange={(event) => {
            setRating(STARS.find((stars) => String(stars) === event.target.value));
          }}
        >
          <option value="">{t('chooseRating')}</option>
          {STARS.map((stars) => (
            <option key={stars} value={stars}>
              {t('stars', { count: stars })}
            </option>
          ))}
        </select>
      </ActionField>
      <ActionInput label={t('title')} maxLength={LIMITS.title} required value={title} onText={setTitle} />
      <ActionText label={t('experience')} maxLength={WORDS_MAX} required value={content} onText={setContent} />
      <label className="agent-check">
        <input type="checkbox" required />
        {t('honest')}
      </label>
    </ActionForm>
  );
};

/** The changes of the account the customer asked for, and no other field of it. */
export const ProfileActionIsland = ({ action, label, onDone }: IWrittenActionProps<'update_profile'>) => {
  const t = useTranslations('assistantActions');
  const { setAccount } = useSession();
  const { firstName, lastName, phone, address } = action;
  const [changes, setChanges] = useState({
    ...(firstName !== undefined && { firstName }),
    ...(lastName !== undefined && { lastName }),
    ...(phone !== undefined && { phone }),
    ...(address !== undefined && { address }),
  });
  const fieldOf = (key: 'firstName' | 'lastName' | 'phone') => ({
    label: t(key),
    maxLength: LIMITS[key],
    value: changes[key],
    onText: (value: string) => {
      setChanges({ ...changes, [key]: value });
    },
  });
  return (
    <ActionForm
      label={label}
      onDone={onDone}
      run={async () => {
        const { user } = await answerOf(visitorApi().PUT('/api/v1/users/me', { body: changes }));
        setAccount(user);
        return { text: t('profileUpdated') };
      }}
    >
      {firstName === undefined ? null : <ActionInput {...fieldOf('firstName')} required />}
      {lastName === undefined ? null : <ActionInput {...fieldOf('lastName')} required />}
      {phone === undefined ? null : <ActionInput {...fieldOf('phone')} type="tel" />}
      {address === undefined ? null : (
        <ActionText
          label={t('address')}
          maxLength={ADDRESS_MAX}
          value={changes.address}
          onText={(value) => {
            setChanges({ ...changes, address: value });
          }}
        />
      )}
    </ActionForm>
  );
};
