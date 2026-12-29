import { Query } from '@nestjs/cqrs';
import type { IConnectionSwitch } from '../../ports/connection-switch.repository.interface.js';

export interface IConnectionSettings {
  /** Whether the server has the key it needs before anybody can turn it on. */
  readonly isConfigured: boolean;
  readonly switches: readonly IConnectionSwitch[];
  /** How many customers have an application at work. */
  readonly customerCount: number;
}

/** What the owner opened, and how many customers use it. */
export class GetConnectionSettingsQuery extends Query<IConnectionSettings> {}
