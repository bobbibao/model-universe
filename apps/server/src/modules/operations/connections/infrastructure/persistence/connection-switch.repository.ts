import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IConnectionSwitch,
  IConnectionSwitchRepository,
  SwitchName,
} from '../../application/ports/connection-switch.repository.interface.js';
import { ConnectionSettingModel } from './connection-setting.model.js';

/** The rows of the table. */
const IDS: Readonly<Record<SwitchName, number>> = { admin: 1, shop: 2, 'shop-bridge': 3 };

@Injectable()
export class ConnectionSwitchRepository implements IConnectionSwitchRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async read(name: SwitchName): Promise<IConnectionSwitch> {
    const row = await ConnectionSettingModel.findByPk(IDS[name]);
    return { name, isOn: row?.isOn ?? false, version: row?.version ?? 0 };
  }

  async change({ name, isOn, version }: IConnectionSwitch, inTransaction: ITransaction): Promise<IConnectionSwitch> {
    const transaction = toSequelizeTransaction(inTransaction);
    await this.sequelize.query('LOCK TABLE connections.connection_setting IN SHARE ROW EXCLUSIVE MODE', {
      transaction,
    });
    const row = await ConnectionSettingModel.findByPk(IDS[name], { transaction });
    if ((row?.version ?? 0) !== version)
      throw new ConflictError('Somebody changed this setting meanwhile.', { reason: 'SETTINGS_CHANGED' });
    const next = { isOn, version: version + 1 };
    await ConnectionSettingModel.upsert({ id: IDS[name], ...next }, { transaction });
    return { name, ...next };
  }
}
