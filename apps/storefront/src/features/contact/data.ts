import type { IconName } from '@mu/ui';
import { CONTACT } from '@/lib/contact';

export const CONTACT_TOPIC_KEYS = [
  'topicAdviceTitle',
  'topicOrderTitle',
  'topicServiceTitle',
  'topicPartnerTitle',
  'topicOther',
] as const;

export type ContactTopicKey = (typeof CONTACT_TOPIC_KEYS)[number];

export interface IContactQuickChannel {
  readonly key: 'phone' | 'zalo' | 'messenger';
  readonly href: string;
  readonly iconName: IconName;
  readonly titleKey: 'callHotline' | 'chatZalo' | 'chatMessenger';
  readonly noteText?: string | undefined;
  readonly noteKey?: 'fastestReply' | undefined;
  readonly isExternal: boolean;
}

export const QUICK_CHANNELS: readonly IContactQuickChannel[] = [
  {
    key: 'phone',
    href: CONTACT.tel,
    iconName: 'phone',
    titleKey: 'callHotline',
    noteText: CONTACT.phoneDisplay,
    isExternal: false,
  },
  {
    key: 'zalo',
    href: CONTACT.zalo,
    iconName: 'spark',
    titleKey: 'chatZalo',
    noteKey: 'fastestReply',
    isExternal: true,
  },
  {
    key: 'messenger',
    href: CONTACT.messenger,
    iconName: 'share',
    titleKey: 'chatMessenger',
    noteText: 'Model Universe',
    isExternal: true,
  },
] as const;

export interface IOtherChannel {
  readonly key: 'tiktok' | 'supportEmail' | 'email';
  readonly iconName: IconName;
  readonly labelKey: 'tiktok' | 'supportEmail' | 'email';
  readonly noteKey: 'tiktokNote' | 'supportEmailNote' | 'emailNote';
  readonly value: string;
  readonly href: string;
  readonly isExternal: boolean;
}

export const OTHER_CHANNELS: readonly IOtherChannel[] = [
  {
    key: 'tiktok',
    iconName: 'spark',
    labelKey: 'tiktok',
    noteKey: 'tiktokNote',
    value: CONTACT.tiktokHandle,
    href: CONTACT.tiktok,
    isExternal: true,
  },
  {
    key: 'supportEmail',
    iconName: 'mail',
    labelKey: 'supportEmail',
    noteKey: 'supportEmailNote',
    value: CONTACT.supportEmail,
    href: `mailto:${CONTACT.supportEmail}`,
    isExternal: false,
  },
  {
    key: 'email',
    iconName: 'mail',
    labelKey: 'email',
    noteKey: 'emailNote',
    value: CONTACT.email,
    href: `mailto:${CONTACT.email}`,
    isExternal: false,
  },
] as const;
