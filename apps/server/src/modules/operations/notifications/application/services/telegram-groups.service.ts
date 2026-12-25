import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '#platform/config/env.schema.js';
import { TOPIC_TEXTS, type Topic, TOPICS } from '../../domain/alert.policy.js';
import {
  CHAT_NOTIFIER,
  type IChatMessage,
  type IChatNotifier,
  type IGroupUpdate,
} from '../ports/chat-notifier.interface.js';
import { TelegramGroupModel } from '../../infrastructure/persistence/telegram-group.model.js';

export const CHAT_OF_TOPIC = {
  orders: 'TELEGRAM_CHAT_ORDERS',
  shipping: 'TELEGRAM_CHAT_SHIPPING',
  payments: 'TELEGRAM_CHAT_PAYMENTS',
  requests: 'TELEGRAM_CHAT_REQUESTS',
  system: 'TELEGRAM_CHAT_SYSTEM',
} as const satisfies Record<Topic, keyof Env>;
const LINK_COMMAND = /^\/ketnoi(?:@\w+)?(?:\s+(\S+))?/i;
const TOPIC_LIST = TOPICS.map((topic) => `/ketnoi ${TOPIC_TEXTS[topic].command}: ${TOPIC_TEXTS[topic].covers}`);

/** Which Telegram group gets which topic. */
@Injectable()
export class TelegramGroupsService {
  private readonly logger = new Logger(TelegramGroupsService.name);

  constructor(
    private readonly config: ConfigService<Env, true>,
    @Inject(CHAT_NOTIFIER) private readonly chat: IChatNotifier,
  ) {}

  /** A group set by hand, the one linked to the topic, or else the main group; `null` without any. */
  async findChat(topic: Topic): Promise<string | null> {
    const fixed = this.config.get(CHAT_OF_TOPIC[topic], { infer: true });
    if (fixed) return fixed;
    const linked = new Map((await TelegramGroupModel.findAll()).map((group) => [group.topic, group.chatId]));
    const main = this.config.get('TELEGRAM_CHAT_ID', { infer: true });
    return linked.get(topic) ?? main ?? linked.get('orders') ?? linked.get('main') ?? null;
  }

  /**
   * The minute job. `/ketnoi <topic>` in a group sends that topic there; `/ketnoi` alone lists the topics. The first
   * group that writes anything becomes the main one, as long as there is no other. The messages name customers, so once
   * a group is known only its members connect another.
   */
  async link(): Promise<void> {
    if (!this.chat.isConfigured()) return;
    let updates = await this.chat.listUpdates();
    while (updates.length) {
      for (const update of updates) await this.follow(update);
      // Asking for the next ones tells Telegram that these are done.
      updates = await this.chat.listUpdates(Math.max(...updates.map(({ id }) => id)) + 1);
    }
  }

  private async follow({ group, senderId, text }: IGroupUpdate): Promise<void> {
    if (!group) return;
    const command = LINK_COMMAND.exec(text.trim());
    if (command) {
      if (!(await this.mayConnect(senderId))) {
        this.logger.warn('Somebody outside the main group tried to connect a Telegram group.', {
          chatId: group.chatId,
        });
        return;
      }
      const topic = TOPICS.find((name) => TOPIC_TEXTS[name].command === command[1]?.toLowerCase());
      if (!topic) {
        await this.reply(group.chatId, { title: 'Chọn loại thông báo cho nhóm này', lines: TOPIC_LIST });
        return;
      }
      const { label, covers } = TOPIC_TEXTS[topic];
      await TelegramGroupModel.upsert({ topic, ...group, linkedAt: new Date() });
      await this.reply(group.chatId, {
        title: `Đã kết nối thông báo ${label}`,
        lines: [`Nhóm này sẽ nhận: ${covers}.`],
      });
      return;
    }
    if (this.config.get('TELEGRAM_CHAT_ID', { infer: true }) || (await TelegramGroupModel.count())) return;
    if (!(await this.mayConnect(senderId))) return;
    await TelegramGroupModel.upsert({ topic: 'main', ...group, linkedAt: new Date() });
    const explanation =
      'Nhóm này nhận mọi thông báo cho đến khi từng loại có nhóm riêng. Tạo nhóm riêng, thêm bot rồi gõ:';
    await this.reply(group.chatId, { title: 'Đã kết nối thông báo của shop', lines: [explanation, ...TOPIC_LIST] });
  }

  private async mayConnect(senderId: number | null): Promise<boolean> {
    const chatId = await this.findTrustedChat();
    if (chatId === null) return true;
    if (senderId === null) return false;
    try {
      return await this.chat.isMember(chatId, senderId);
    } catch (error) {
      this.logger.warn('Telegram did not say who is in the main group.', error);
      return false;
    }
  }

  /** The main group, or else the first one that was linked or set by hand. */
  private async findTrustedChat(): Promise<string | null> {
    const main = this.config.get('TELEGRAM_CHAT_ID', { infer: true });
    if (main) return main;
    const linked = await TelegramGroupModel.findAll({ order: [['linkedAt', 'ASC']] });
    const first = linked.find(({ topic }) => topic === 'main') ?? linked[0];
    if (first) return first.chatId;
    const fixed = TOPICS.map((topic) => this.config.get(CHAT_OF_TOPIC[topic], { infer: true }));
    return fixed.find(Boolean) ?? null;
  }

  /** The group is linked even when it does not hear about it. */
  private async reply(chatId: string, message: IChatMessage): Promise<void> {
    try {
      await this.chat.send(chatId, message);
    } catch (error) {
      this.logger.warn('A Telegram group did not get the answer to its command.', error);
    }
  }
}
