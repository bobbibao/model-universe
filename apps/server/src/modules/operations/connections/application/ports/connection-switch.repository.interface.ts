import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Audience } from '../../domain/connection-scope.js';

/** What the owner opens and closes: the endpoint of each audience, and the bridge to the whole API for customers. */
export const SWITCH_NAMES = ['admin', 'shop', 'shop-bridge'] as const satisfies readonly (Audience | 'shop-bridge')[];
export type SwitchName = (typeof SWITCH_NAMES)[number];

export interface IConnectionSwitch {
  readonly name: SwitchName;
  readonly isOn: boolean;
  /** 0 until somebody turned it on the first time. */
  readonly version: number;
}

export interface IConnectionSwitchRepository {
  read(name: SwitchName): Promise<IConnectionSwitch>;
  /** `ConflictError` when somebody changed it since `version`. */
  change(wanted: IConnectionSwitch, transaction: ITransaction): Promise<IConnectionSwitch>;
}

export const CONNECTION_SWITCH_REPOSITORY = Symbol('CONNECTION_SWITCH_REPOSITORY');
