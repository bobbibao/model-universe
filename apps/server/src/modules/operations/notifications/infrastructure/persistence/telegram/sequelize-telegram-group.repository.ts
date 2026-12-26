import { Injectable } from '@nestjs/common';
import type {
  ITelegramGroup,
  ITelegramGroupRepository,
} from '../../../application/telegram/ports/telegram-group.repository.interface.js';
import { TelegramGroupModel } from './telegram-group.model.js';

@Injectable()
export class SequelizeTelegramGroupRepository implements ITelegramGroupRepository {
  async list(): Promise<ITelegramGroup[]> {
    const rows = await TelegramGroupModel.findAll({
      order: [
        ['linkedAt', 'ASC'],
        ['topic', 'ASC'],
      ],
    });
    return rows.map(({ topic, chatId, title }) => ({ topic, chatId, title }));
  }

  async link(group: ITelegramGroup): Promise<void> {
    await TelegramGroupModel.upsert({ ...group, linkedAt: new Date() });
  }
}
