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
  readonly text: string;
}

export interface IChatNotifier {
  isConfigured(): boolean;
  /** The id of the message. Throws when it was not taken. */
  send(chatId: string, message: IChatMessage): Promise<string>;
  /** What happened from this update on; the ones before it are done and never come again. */
  listUpdates(fromId?: number): Promise<readonly IGroupUpdate[]>;
}

export const CHAT_NOTIFIER = Symbol('CHAT_NOTIFIER');
