import { Command } from '@nestjs/cqrs';

/** The minute job: tells the ad platforms of the purchases that wait. */
export class SendConversionsCommand extends Command<void> {}
