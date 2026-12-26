import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { WaybillBooker } from '../../waybill.booker.js';
import { BookWaybillCommand } from './book-waybill.command.js';

@CommandHandler(BookWaybillCommand)
export class BookWaybillHandler implements ICommandHandler<BookWaybillCommand> {
  constructor(private readonly booker: WaybillBooker) {}

  execute({ wish }: BookWaybillCommand): Promise<void> {
    return this.booker.book(wish);
  }
}
