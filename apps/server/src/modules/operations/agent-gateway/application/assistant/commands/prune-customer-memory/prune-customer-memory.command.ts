import { Command } from '@nestjs/cqrs';

/** The hourly job: what customers said is deleted after the days an admin set, also while the memory is off. */
export class PruneCustomerMemoryCommand extends Command<void> {}
