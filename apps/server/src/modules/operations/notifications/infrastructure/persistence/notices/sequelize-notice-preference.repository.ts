import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  INoticePreferenceRepository,
  ITopicChoice,
} from '../../../application/notices/ports/notice-preference.repository.interface.js';
import type { INoticeChoice, NoticeTopic } from '../../../domain/notices/notice-topic.policy.js';
import { NoticePreferenceModel } from './notice-preference.model.js';

const toChoice = ({ topic, hasEmail, hasInbox, hasPush }: NoticePreferenceModel): ITopicChoice => ({
  topic,
  hasEmail,
  hasInbox,
  hasPush,
});

@Injectable()
export class SequelizeNoticePreferenceRepository implements INoticePreferenceRepository {
  async list(userId: number): Promise<ITopicChoice[]> {
    return (await NoticePreferenceModel.findAll({ where: { userId } })).map(toChoice);
  }

  async find(userId: number, topic: NoticeTopic, transaction: ITransaction): Promise<INoticeChoice | null> {
    const row = await NoticePreferenceModel.findOne({
      where: { userId, topic },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toChoice(row);
  }

  async save(userId: number, choices: readonly ITopicChoice[]): Promise<void> {
    await NoticePreferenceModel.bulkCreate(
      choices.map((choice) => ({ userId, ...choice })),
      { updateOnDuplicate: ['hasEmail', 'hasInbox', 'hasPush'] },
    );
  }
}
