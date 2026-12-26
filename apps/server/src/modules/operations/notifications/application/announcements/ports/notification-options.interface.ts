import type { Topic } from '../../../domain/alerts/alert.policy.js';

export interface INotificationOptions {
  /** The address of the shop, for the links in messages. */
  readonly shopUrl: string;
  /** The Telegram group of everything without a group of its own. */
  readonly mainChatId: string | undefined;
  /** The groups set by hand; they win over the linked ones. */
  readonly chatIds: Readonly<Record<Topic, string | undefined>>;
  /** Where the worker tells the api process about new notices. */
  readonly redisUrl: string;
}

export const NOTIFICATION_OPTIONS = Symbol('NOTIFICATION_OPTIONS');
