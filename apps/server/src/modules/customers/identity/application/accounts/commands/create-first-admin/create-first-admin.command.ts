import { Command } from '@nestjs/cqrs';

/** A new installation needs one admin; nothing happens once there is any. */
export class CreateFirstAdminCommand extends Command<void> {
  constructor(
    readonly email: string,
    readonly password: string,
  ) {
    super();
  }
}
