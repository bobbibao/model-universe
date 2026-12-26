import { Command } from '@nestjs/cqrs';

export interface ISecondFactorSetup {
  /** To type into the app where the QR code cannot be scanned. */
  readonly secret: string;
  readonly uri: string;
}

/** An admin or staff member adds an authenticator app; to replace one, `code` proves the current one. */
export class BeginSecondFactorSetupCommand extends Command<ISecondFactorSetup> {
  constructor(
    readonly email: string,
    readonly password: string,
    readonly code: string | undefined,
    readonly sourceIp: string,
  ) {
    super();
  }
}
