import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { PartProductsFacade } from '../../products/index.js';
import { partSku } from '../policies/part-sku.policy.js';

@Injectable()
export class PartSkuService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly products: PartProductsFacade,
  ) {}

  /** The next number of the group. Two people never get the same one: the second waits for the first. */
  async next(groupCode: string, transaction: ITransaction): Promise<string> {
    const sku = partSku(groupCode, await this.count(groupCode, transaction));
    // Somebody typed this one by hand before.
    return (await this.products.isSkuTaken(sku, transaction)) ? this.next(groupCode, transaction) : sku;
  }

  async requireFree(sku: string, transaction: ITransaction): Promise<void> {
    if (await this.products.isSkuTaken(sku, transaction))
      throw new ConflictError('Another product has this SKU.', { reason: 'SKU_TAKEN' });
  }

  private async count(groupCode: string, transaction: ITransaction): Promise<number> {
    const [counter] = await this.sequelize.query<{ number: number }>(
      `INSERT INTO parts.sku_counter AS counter (code, last_number) VALUES (:groupCode, 1)
       ON CONFLICT (code) DO UPDATE SET last_number = counter.last_number + 1
       RETURNING last_number AS number`,
      { replacements: { groupCode }, type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    if (!counter) throw new Error(`No number for ${groupCode}.`);
    return counter.number;
  }
}
