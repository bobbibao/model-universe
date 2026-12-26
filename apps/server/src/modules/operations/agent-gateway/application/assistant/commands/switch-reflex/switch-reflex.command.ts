import { Command } from '@nestjs/cqrs';
import type { IReflex } from '../../ports/reflex-book.interface.js';

/** An admin switches one learned answer off, or lets it start again. */
export class SwitchReflexCommand extends Command<IReflex> {
  constructor(
    readonly reflexId: string,
    readonly isOn: boolean,
    readonly actorUserId: number,
  ) {
    super();
  }
}
