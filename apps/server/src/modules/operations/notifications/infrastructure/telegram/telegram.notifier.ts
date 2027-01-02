import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Env } from '#platform/config/env.schema.js';
import type {
  IChatMessage,
  IChatNotifier,
  IGroupUpdate,
  ISentChatMessage,
} from '../../application/deliveries/chat-notifier.interface.js';

const API_URL = 'https://api.telegram.org';
const TIMEOUT_MS = 10_000;
/** A page waits for this answer. */
const TITLE_TIMEOUT_MS = 2000;
const MAX_LENGTH = 4000;

const answerSchema = z.object({ ok: z.boolean(), description: z.string().optional(), result: z.unknown().optional() });
const chatSchema = z.object({ id: z.int(), type: z.string(), title: z.string().default('') });
const botSchema = z.object({ username: z.string() });
const groupSchema = z.object({ title: z.string().default('') });
/** Without a title the message still went out: an error here would send it again. */
const sentSchema = z.object({ message_id: z.int(), chat: groupSchema.default({ title: '' }) });
const senderSchema = z.object({ id: z.int() }).optional();
const memberSchema = z.object({ status: z.string(), is_member: z.boolean().default(false) });
const IN_GROUP = ['creator', 'administrator', 'member'];
const updatesSchema = z.array(
  z.object({
    update_id: z.int(),
    message: z.object({ chat: chatSchema, from: senderSchema, text: z.string().default('') }).optional(),
    my_chat_member: z.object({ chat: chatSchema, from: senderSchema }).optional(),
  }),
);

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const escapeText = (text: string): string => text.replace(/[&<>]/g, (character) => ESCAPES[character] ?? '');

const toPayload = (chatId: string, { title, lines, link }: IChatMessage) => {
  // Cut before the markup is added: Telegram refuses a tag or an entity that is cut in half.
  let left = MAX_LENGTH;
  const fitting = lines.filter((line) => (left -= escapeText(line).length + 1) >= 0);
  // Telegram refuses a button that leads to a local address.
  const hasButton = link?.url.startsWith('https://') ?? false;
  const text = [`<b>${escapeText(title)}</b>`, ...fitting.map(escapeText), ...(link && !hasButton ? [link.url] : [])];
  return {
    chat_id: chatId,
    text: text.join('\n'),
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(hasButton && { reply_markup: { inline_keyboard: [[link]] } }),
  };
};

/** The shop's bot. Its token is in every address, so no error repeats an address. */
@Injectable()
export class TelegramNotifier implements IChatNotifier {
  private readonly token: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    this.token = config.get('TELEGRAM_BOT_TOKEN', { infer: true });
  }

  isConfigured(): boolean {
    return this.token !== undefined;
  }

  async findBotName(): Promise<string> {
    return botSchema.parse(await this.call('getMe', {})).username;
  }

  /** Telegram refuses a chat the bot is not in. */
  async findChatTitle(chatId: string): Promise<string> {
    return groupSchema.parse(await this.call('getChat', { chat_id: chatId }, TITLE_TIMEOUT_MS)).title;
  }

  async send(chatId: string, message: IChatMessage): Promise<ISentChatMessage> {
    const { message_id: id, chat } = sentSchema.parse(await this.call('sendMessage', toPayload(chatId, message)));
    return { messageId: String(id), chatTitle: chat.title };
  }

  async isMember(chatId: string, userId: number): Promise<boolean> {
    const answer = await this.call('getChatMember', { chat_id: chatId, user_id: userId });
    const { status, is_member: isMember } = memberSchema.parse(answer);
    // A restricted person can be in the group or have left it.
    return IN_GROUP.includes(status) || (status === 'restricted' && isMember);
  }

  async listUpdates(fromId?: number): Promise<readonly IGroupUpdate[]> {
    const updates = await this.call('getUpdates', {
      timeout: 0,
      allowed_updates: ['message', 'my_chat_member'],
      ...(fromId !== undefined && { offset: fromId }),
    });
    return updatesSchema.parse(updates).map(({ update_id: id, message, my_chat_member: membership }) => {
      const { chat, from } = message ?? membership ?? {};
      const isGroup = chat?.type === 'group' || chat?.type === 'supergroup';
      const group = isGroup ? { chatId: String(chat.id), title: chat.title } : null;
      return { id, group, senderId: from?.id ?? null, text: message?.text ?? '' };
    });
  }

  private async call(method: string, payload: object, timeoutMs = TIMEOUT_MS): Promise<unknown> {
    if (this.token === undefined) throw new Error('Telegram is not configured (TELEGRAM_BOT_TOKEN).');
    let status: number;
    let body: unknown;
    try {
      const response = await fetch(`${API_URL}/bot${this.token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
      status = response.status;
      body = await response.json();
    } catch {
      throw new Error('Telegram did not answer.');
    }
    const answer = answerSchema.safeParse(body).data;
    if (!answer?.ok) throw new Error(`Telegram refused: ${status} ${answer?.description ?? ''}`.trim());
    return answer.result;
  }
}
