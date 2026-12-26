import type { Topic } from '../../../domain/alerts/alert.policy.js';

export interface ITelegramGroup {
  /** `main` gets the topics without a group of their own. */
  readonly topic: Topic | 'main';
  readonly chatId: string;
  readonly title: string;
}

/** The Telegram groups that were linked from inside Telegram, one for each topic. */
export interface ITelegramGroupRepository {
  /** The first one linked comes first. */
  list(): Promise<ITelegramGroup[]>;
  /** The topic goes to this group from now on. */
  link(group: ITelegramGroup): Promise<void>;
}

export const TELEGRAM_GROUP_REPOSITORY = Symbol('TELEGRAM_GROUP_REPOSITORY');
