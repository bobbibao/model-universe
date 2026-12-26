import { Command } from '@nestjs/cqrs';

/** The hourly job: points for the orders whose days of return control have passed. */
export class CreditMaturedOrdersCommand extends Command<void> {}
