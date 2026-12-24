import type { ChannelName } from '@/features/shell/components/channel-mark';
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
  /** Without the mark of a messenger, a plain icon. */
  readonly mark?: ChannelName | undefined;
  readonly titleKey: 'callHotline' | 'chatZalo' | 'chatMessenger';
  readonly noteText?: string | undefined;
  readonly noteKey?: 'fastestReply' | undefined;
  readonly isExternal: boolean;
}

export const QUICK_CHANNELS: readonly IContactQuickChannel[] = [
  {
    key: 'phone',
    href: CONTACT.tel,
    titleKey: 'callHotline',
    noteText: CONTACT.phoneDisplay,
    isExternal: false,
  },
  {
    key: 'zalo',
    href: CONTACT.zalo,
    mark: 'zalo',
    titleKey: 'chatZalo',
    noteKey: 'fastestReply',
    isExternal: true,
  },
  {
    key: 'messenger',
    href: CONTACT.messenger,
    mark: 'messenger',
    titleKey: 'chatMessenger',
    noteText: 'Model Universe',
    isExternal: true,
  },
] as const;

export interface IOtherChannel {
  readonly key: 'tiktok' | 'supportEmail' | 'email';
  readonly mark?: ChannelName | undefined;
  readonly labelKey: 'tiktok' | 'supportEmail' | 'email';
  readonly noteKey: 'tiktokNote' | 'supportEmailNote' | 'emailNote';
  readonly value: string;
  readonly href: string;
  readonly isExternal: boolean;
}

export const OTHER_CHANNELS: readonly IOtherChannel[] = [
  {
    key: 'tiktok',
    mark: 'tiktok',
    labelKey: 'tiktok',
    noteKey: 'tiktokNote',
    value: CONTACT.tiktokHandle,
    href: CONTACT.tiktok,
    isExternal: true,
  },
  {
    key: 'supportEmail',
    labelKey: 'supportEmail',
    noteKey: 'supportEmailNote',
    value: CONTACT.supportEmail,
    href: `mailto:${CONTACT.supportEmail}`,
    isExternal: false,
  },
  {
    key: 'email',
    labelKey: 'email',
    noteKey: 'emailNote',
    value: CONTACT.email,
    href: `mailto:${CONTACT.email}`,
    isExternal: false,
  },
] as const;
