import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import {
  DEFAULT_CHOICE,
  type INoticeChoice,
  isRequired,
  NOTICE_TOPICS,
  settleChoice,
  topicOfNotice,
} from '../../../domain/notices/notice-topic.policy.js';
import {
  type INoticePreferenceRepository,
  type ITopicChoice,
  NOTICE_PREFERENCE_REPOSITORY,
} from '../ports/notice-preference.repository.interface.js';
import { type IPushSender, type IPushTarget, PUSH_SENDER } from '../../push/ports/push-sender.interface.js';
import {
  type IPushSubscriptionRepository,
  PUSH_SUBSCRIPTION_REPOSITORY,
} from '../../push/ports/push-subscription.repository.interface.js';

export interface INoticePreferencesView {
  readonly topics: readonly (ITopicChoice & { readonly isRequired: boolean })[];
  readonly pushKey: string | null;
}

/** More browsers than a person uses; the oldest ones make room. */
const MAX_BROWSERS = 10;

/** How a customer wants to hear from the shop, and on which browsers. */
@Injectable()
export class PreferencesService {
  constructor(
    @Inject(NOTICE_PREFERENCE_REPOSITORY) private readonly choices: INoticePreferenceRepository,
    @Inject(PUSH_SUBSCRIPTION_REPOSITORY) private readonly browsers: IPushSubscriptionRepository,
    @Inject(PUSH_SENDER) private readonly push: IPushSender,
  ) {}

  async get(userId: number): Promise<INoticePreferencesView> {
    const choices = await this.choices.list(userId);
    const topics = NOTICE_TOPICS.map((topic) => {
      const { hasEmail, hasInbox, hasPush } = settleChoice(
        topic,
        choices.find((choice) => choice.topic === topic) ?? DEFAULT_CHOICE,
      );
      return { topic, isRequired: isRequired(topic), hasEmail, hasInbox, hasPush };
    });
    return { topics, pushKey: this.push.applicationKey };
  }

  async save(userId: number, choices: readonly ITopicChoice[]): Promise<INoticePreferencesView> {
    await this.choices.save(
      userId,
      choices.map(({ topic, ...choice }) => ({ topic, ...settleChoice(topic, choice) })),
    );
    return this.get(userId);
  }

  async choiceFor(userId: number, kind: string, unit: ITransaction): Promise<INoticeChoice> {
    const topic = topicOfNotice(kind);
    return settleChoice(topic, (await this.choices.find(userId, topic, unit)) ?? DEFAULT_CHOICE);
  }

  /** The browsers a notice goes to; none while Web Push is off. */
  async browsersOf(userId: number, unit: ITransaction): Promise<number[]> {
    return this.push.applicationKey === null ? [] : this.browsers.listIds(userId, unit);
  }

  async subscribe(userId: number, browser: IPushTarget): Promise<void> {
    await this.browsers.save(userId, browser);
    await this.browsers.keepNewest(userId, MAX_BROWSERS);
  }

  unsubscribe(userId: number, endpoint: string): Promise<void> {
    return this.browsers.removeByEndpoint(userId, endpoint);
  }
}
