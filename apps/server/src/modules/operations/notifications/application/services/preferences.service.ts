import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { NoticePreferenceModel } from '../../infrastructure/persistence/notice-preference.model.js';
import {
  DEFAULT_CHOICE,
  type INoticeChoice,
  isRequired,
  NOTICE_TOPICS,
  settleChoice,
  topicOfNotice,
} from '../../domain/notice-topic.policy.js';
import type {
  NoticePreferencesDto,
  PushSubscriptionDto,
  SaveNoticePreferencesDto,
} from '../../presentation/dto/notification.dto.js';
import { PUSH_SENDER, type IPushSender } from '../ports/push-sender.interface.js';
import { PushSubscriptionModel } from '../../infrastructure/persistence/push-subscription.model.js';

/** More browsers than a person uses; the oldest ones make room. */
const MAX_BROWSERS = 10;

/** How a customer wants to hear from the shop, and on which browsers. */
@Injectable()
export class PreferencesService {
  constructor(@Inject(PUSH_SENDER) private readonly push: IPushSender) {}

  async get(userId: number): Promise<NoticePreferencesDto> {
    const rows = await NoticePreferenceModel.findAll({ where: { userId } });
    const topics = NOTICE_TOPICS.map((topic) => {
      const { hasEmail, hasInbox, hasPush } = settleChoice(
        topic,
        rows.find((row) => row.topic === topic) ?? DEFAULT_CHOICE,
      );
      return { topic, isRequired: isRequired(topic), hasEmail, hasInbox, hasPush };
    });
    return { topics, pushKey: this.push.applicationKey };
  }

  async save(userId: number, { topics }: SaveNoticePreferencesDto): Promise<NoticePreferencesDto> {
    await NoticePreferenceModel.bulkCreate(
      topics.map(({ topic, ...choice }) => ({ userId, topic, ...settleChoice(topic, choice) })),
      { updateOnDuplicate: ['hasEmail', 'hasInbox', 'hasPush'] },
    );
    return this.get(userId);
  }

  async choiceFor(userId: number, kind: string, unit: ITransaction): Promise<INoticeChoice> {
    const topic = topicOfNotice(kind);
    const row = await NoticePreferenceModel.findOne({
      where: { userId, topic },
      transaction: toSequelizeTransaction(unit),
    });
    return settleChoice(topic, row ?? DEFAULT_CHOICE);
  }

  /** The browsers a notice goes to; none while Web Push is off. */
  async browsersOf(userId: number, unit: ITransaction): Promise<number[]> {
    if (this.push.applicationKey === null) return [];
    const transaction = toSequelizeTransaction(unit);
    const rows = await PushSubscriptionModel.findAll({ attributes: ['id'], where: { userId }, transaction });
    return rows.map((row) => row.id as number);
  }

  /** The same browser again takes the new keys, and the account that uses it now. */
  async subscribe(userId: number, { endpoint, keys }: PushSubscriptionDto): Promise<void> {
    await PushSubscriptionModel.upsert(
      { userId, endpoint, publicKey: keys.p256dh, authSecret: keys.auth },
      { conflictFields: ['endpoint'] },
    );
    const rows = await PushSubscriptionModel.findAll({
      attributes: ['id'],
      where: { userId },
      order: [['id', 'DESC']],
      offset: MAX_BROWSERS,
    });
    await PushSubscriptionModel.destroy({ where: { id: rows.map((row) => row.id as number) } });
  }

  async unsubscribe(userId: number, endpoint: string): Promise<void> {
    await PushSubscriptionModel.destroy({ where: { userId, endpoint } });
  }
}
