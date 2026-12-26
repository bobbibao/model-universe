import { Command } from '@nestjs/cqrs';

/** Saves the report of yesterday once and tells the people of the shop when something is wrong. Safe to repeat. */
export class ReconcilePromotionsCommand extends Command<void> {}
