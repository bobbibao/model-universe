import { Inject, Injectable, Logger } from '@nestjs/common';
import { TOPIC_TEXTS, type Topic, TOPICS } from '../../domain/alert.policy.js';
import { CHAT_NOTIFIER, type IChatMessage, type IChatNotifier, type IGroupUpdate } from './chat-notifier.interface.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../announcements/notification-options.interface.js';
import {
  type ITelegramGroup,
  type ITelegramGroupRepository,
  TELEGRAM_GROUP_REPOSITORY,
} from './telegram-group.repository.interface.js';

const LINK_COMMAND = /^\/ketnoi(?:@\w+)?(?:\s+(\S+))?/i;
const TOPIC_LIST = TOPICS.map((topic) => `/ketnoi ${TOPIC_TEXTS[topic].command}: ${TOPIC_TEXTS[topic].covers}`);
/** How long the title of a group is not asked for again. */
const TITLE_MS = 5 * 60_000;

/** Which Telegram group gets which topic. */
@Injectable()
export class TelegramGroupsService {
  private readonly logger = new Logger(TelegramGroupsService.name);
  private readonly titles = new Map<string, { readonly title: Promise<string>; readonly until: number }>();

  constructor(
    @Inject(TELEGRAM_GROUP_REPOSITORY) private readonly groups: ITelegramGroupRepository,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
    @Inject(CHAT_NOTIFIER) private readonly chat: IChatNotifier,
  ) {}

  /** A group set by hand, the one linked to the topic, or else the main group; `null` without any. */
  async findChat(topic: Topic): Promise<string | null> {
    return this.chatOf(topic, await this.groups.list());
  }

  /** The groups that get these topics now, as people see them in Telegram; without those nobody can name. */
  async titlesOf(topics: readonly Topic[]): Promise<Map<Topic, string>> {
    const linked = await this.groups.list();
    const named = await Promise.all(
      [...new Set(topics)].map(async (topic): Promise<readonly [Topic, string]> => {
        const chatId = this.chatOf(topic, linked);
        const title = linked.find((group) => group.chatId === chatId)?.title;
        return [topic, title ?? (chatId === null ? '' : await this.titleOf(chatId))];
      }),
    );
    return new Map(named.filter(([, title]) => title !== ''));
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

  private chatOf(topic: Topic, groups: readonly ITelegramGroup[]): string | null {
    const { chatIds, mainChatId } = this.options;
    if (chatIds[topic]) return chatIds[topic];
    const linked = new Map(groups.map((group) => [group.topic, group.chatId]));
    return linked.get(topic) ?? mainChatId ?? linked.get('orders') ?? linked.get('main') ?? null;
  }

  /** Only Telegram knows the title of a group set by hand. Empty when it does not say. */
  private titleOf(chatId: string): Promise<string> {
    const known = this.titles.get(chatId);
    if (known && known.until > Date.now()) return known.title;
    const title = this.chat.isConfigured() ? this.chat.findChatTitle(chatId).catch(() => '') : Promise.resolve('');
    this.titles.set(chatId, { title, until: Date.now() + TITLE_MS });
    return title;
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
      await this.groups.link({ topic, ...group });
      await this.reply(group.chatId, {
        title: `Đã kết nối thông báo ${label}`,
        lines: [`Nhóm này sẽ nhận: ${covers}.`],
      });
      return;
    }
    if (this.options.mainChatId || (await this.groups.list()).length) return;
    if (!(await this.mayConnect(senderId))) return;
    await this.groups.link({ topic: 'main', ...group });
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
    const { chatIds, mainChatId } = this.options;
    if (mainChatId) return mainChatId;
    const linked = await this.groups.list();
    const first = linked.find(({ topic }) => topic === 'main') ?? linked[0];
    if (first) return first.chatId;
    return TOPICS.map((topic) => chatIds[topic]).find(Boolean) ?? null;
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
