import { Command } from '@nestjs/cqrs';

/** Keeps the offers the shop always has: adds a missing one and moves the end of one that ends soon. Safe to repeat. */
export class RenewStandingOffersCommand extends Command<void> {}
