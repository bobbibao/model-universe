import { z } from 'zod';

export const chatMessageSchema = z.object({
  title: z.string(),
  lines: z.array(z.string()),
  link: z.object({ text: z.string(), url: z.string() }).optional(),
});
export type IChatMessage = z.output<typeof chatMessageSchema>;

/** Something was written in a group the bot is in, or the bot was added to it. */
export interface IGroupUpdate {
  readonly id: number;
  /** `null` for a chat that is not a group. */
  readonly group: { readonly chatId: string; readonly title: string } | null;
  /** Who wrote it or added the bot; `null` when Telegram does not say. */
  readonly senderId: number | null;
  readonly text: string;
}

export interface ISentChatMessage {
  readonly messageId: string;
  /** The group as people see it in Telegram. */
  readonly chatTitle: string;
}

export interface IChatNotifier {
  isConfigured(): boolean;
  /** Throws when it was not taken. */
  send(chatId: string, message: IChatMessage): Promise<ISentChatMessage>;
  /** The group as people see it in Telegram. Throws when the bot is not in it. */
  findChatTitle(chatId: string): Promise<string>;
  /** Whether this person is in the group now. Throws when Telegram does not know the group or the person. */
  isMember(chatId: string, userId: number): Promise<boolean>;
  /** What happened from this update on; the ones before it are done and never come again. */
  listUpdates(fromId?: number): Promise<readonly IGroupUpdate[]>;
}

export const CHAT_NOTIFIER = Symbol('CHAT_NOTIFIER');
