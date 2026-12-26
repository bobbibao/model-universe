import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INoticeChoice, NoticeTopic } from '../../../domain/notices/notice-topic.policy.js';

export interface ITopicChoice extends INoticeChoice {
  readonly topic: NoticeTopic;
}

/** What customers chose; a topic without a choice keeps the default. */
export interface INoticePreferenceRepository {
  list(userId: number): Promise<ITopicChoice[]>;
  find(userId: number, topic: NoticeTopic, transaction: ITransaction): Promise<INoticeChoice | null>;
  save(userId: number, choices: readonly ITopicChoice[]): Promise<void>;
}

export const NOTICE_PREFERENCE_REPOSITORY = Symbol('NOTICE_PREFERENCE_REPOSITORY');
