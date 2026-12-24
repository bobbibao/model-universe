import { Command } from '@nestjs/cqrs';

export interface IOfferAnswer {
  readonly expectedVersion: number;
  readonly decision: 'accepted' | 'rejected';
  /** What should be different; only with `rejected`. */
  readonly note?: string | undefined;
}

/** The customer accepts the offer, or asks for another one. The same answer again changes nothing. */
export class AnswerOfferCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly customerUserId: number,
    readonly answer: IOfferAnswer,
  ) {
    super();
  }
}
