import { Command } from '@nestjs/cqrs';
import type { INewUnit } from '../../../buybacks/commands/submit-buyback/submit-buyback.command.js';

/** A customer asks for a loan on a unit; answers the id of the contract. Safe to repeat with the same key. */
export class SubmitPawnCommand extends Command<number> {
  constructor(
    readonly userId: number,
    readonly requestKey: string,
    readonly input: INewUnit,
  ) {
    super();
  }
}
