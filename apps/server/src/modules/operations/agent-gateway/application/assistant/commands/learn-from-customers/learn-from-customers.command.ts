import { Command } from '@nestjs/cqrs';

/** The minute job: notes what customers told the assistant about themselves, and drops what they said. */
export class LearnFromCustomersCommand extends Command<void> {}
