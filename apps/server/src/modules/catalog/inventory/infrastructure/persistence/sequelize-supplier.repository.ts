import { Injectable } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ISupplierRepository, ISupplierSearch } from '../../application/ports/supplier.repository.interface.js';
import type { ISupplier, ISupplierDetails } from '../../domain/supplier.js';
import { SupplierModel } from './supplier.model.js';

const SEARCHED = ['name', 'contactName', 'contactEmail', 'contactPhone'];

const toSupplier = (row: SupplierModel): ISupplier => ({
  id: row.id as number,
  name: row.name,
  contactName: row.contactName,
  contactPhone: row.contactPhone,
  contactEmail: row.contactEmail,
  website: row.website,
  logo: row.logo,
  isActive: row.isActive,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeSupplierRepository implements ISupplierRepository {
  async search({ text, isActive, sort, direction, page, perPage }: ISupplierSearch): Promise<IPage<ISupplier>> {
    // A % or _ somebody types is that character, not a wildcard.
    const pattern = text === undefined ? null : `%${text.replaceAll(/[\\%_]/g, String.raw`\$&`)}%`;
    const where: WhereOptions = {
      ...(isActive !== undefined && { isActive }),
      ...(pattern !== null && { [Op.or]: SEARCHED.map((column) => ({ [column]: { [Op.iLike]: pattern } })) }),
    };
    const { rows, count } = await SupplierModel.findAndCountAll({
      where,
      order: [
        [sort, direction],
        ['id', direction],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toSupplier), page, perPage, total: count };
  }

  async listActive(): Promise<ISupplier[]> {
    const rows = await SupplierModel.findAll({
      where: { isActive: true },
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return rows.map(toSupplier);
  }

  async findMany(ids: readonly number[]): Promise<ReadonlyMap<number, ISupplier>> {
    const rows = await SupplierModel.findAll({ where: { id: { [Op.in]: [...ids] } } });
    return new Map(rows.map((row) => [row.id as number, toSupplier(row)]));
  }

  async lock(id: number, transaction: ITransaction): Promise<ISupplier | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await SupplierModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    return row && toSupplier(row);
  }

  async add(details: ISupplierDetails): Promise<ISupplier> {
    return toSupplier(await SupplierModel.create({ ...details }));
  }

  async update(id: number, details: ISupplierDetails): Promise<ISupplier | null> {
    const [, [row]] = await SupplierModel.update({ ...details }, { where: { id }, returning: true });
    return row ? toSupplier(row) : null;
  }

  async remove(id: number, transaction: ITransaction): Promise<void> {
    await SupplierModel.destroy({ where: { id }, transaction: toSequelizeTransaction(transaction) });
  }
}
