import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface IConnectionSwitch {
  readonly isOn: boolean;
  /** 0 until somebody turned it on the first time. */
  readonly version: number;
}

export interface IConnectionSwitchRepository {
  read(): Promise<IConnectionSwitch>;
  /** `ConflictError` when somebody changed it since `version`. */
  change(wanted: IConnectionSwitch, transaction: ITransaction): Promise<IConnectionSwitch>;
}

export const CONNECTION_SWITCH_REPOSITORY = Symbol('CONNECTION_SWITCH_REPOSITORY');
