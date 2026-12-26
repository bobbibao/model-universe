export interface IInbox {
  /**
   * Runs `work` unless `handlerName` already finished this event. A crash before the record is written runs it again,
   * so `work` must be safe to repeat.
   */
  once(eventId: string, handlerName: string, work: () => Promise<unknown>): Promise<void>;
}

export const INBOX = Symbol('INBOX');
