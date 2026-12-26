import { z } from 'zod';

export interface IPushTarget {
  readonly endpoint: string;
  readonly publicKey: string;
  readonly authSecret: string;
}

/** What the browser shows, and the page a click opens. */
export const pushMessageSchema = z.object({ title: z.string(), url: z.string() });
export type PushMessage = z.output<typeof pushMessageSchema>;

export interface IPushSender {
  /** What a browser needs to subscribe; `null` while Web Push is off. */
  readonly applicationKey: string | null;
  /** `gone`: the browser does not want messages any more. Rejects when it can be tried again. */
  send(target: IPushTarget, message: PushMessage): Promise<'sent' | 'gone'>;
}

export const PUSH_SENDER = Symbol('PUSH_SENDER');
