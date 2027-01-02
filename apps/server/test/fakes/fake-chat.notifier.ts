import type {
  IChatMessage,
  IChatNotifier,
  IGroupUpdate,
  ISentChatMessage,
} from '#modules/operations/notifications/application/deliveries/chat-notifier.interface.js';

/** Keeps the messages to the Telegram groups, and answers what groups wrote. */
export class FakeChatNotifier implements IChatNotifier {
  readonly sent: { readonly chatId: string; readonly message: IChatMessage }[] = [];
  updates: IGroupUpdate[] = [];
  /** Who is in which group, as `chat:person`. */
  readonly members = new Set<string>();
  hasBot = true;
  isFailing = false;

  isConfigured(): boolean {
    return this.hasBot;
  }

  send(chatId: string, message: IChatMessage): Promise<ISentChatMessage> {
    if (this.isFailing) return Promise.reject(new Error('Telegram did not answer.'));
    this.sent.push({ chatId, message });
    return Promise.resolve({ messageId: String(this.sent.length), chatTitle: `Nhóm ${chatId}` });
  }

  findChatTitle(chatId: string): Promise<string> {
    if (this.isFailing) return Promise.reject(new Error('Telegram did not answer.'));
    return Promise.resolve(`Nhóm ${chatId}`);
  }

  isMember(chatId: string, userId: number): Promise<boolean> {
    if (this.isFailing) return Promise.reject(new Error('Telegram did not answer.'));
    return Promise.resolve(this.members.has(`${chatId}:${userId}`));
  }

  listUpdates(fromId = 0): Promise<readonly IGroupUpdate[]> {
    this.updates = this.updates.filter(({ id }) => id >= fromId);
    return Promise.resolve(this.updates);
  }
}
