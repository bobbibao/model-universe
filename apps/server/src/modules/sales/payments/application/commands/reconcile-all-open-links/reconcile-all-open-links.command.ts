import { Command } from '@nestjs/cqrs';

/** The minute job of the worker: open links nobody asked payOS about lately. */
export class ReconcileAllOpenLinksCommand extends Command<void> {}
