import { Command } from '@nestjs/cqrs';

/** Tells the carrier where to report the parcels. */
export class RegisterWebhookCommand extends Command<void> {}
