import { Injectable } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { containsPattern, foldedContains } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAccountDirectory,
  IAccountFilter,
  IAccountPageRequest,
  IPage,
} from '../../application/ports/account-directory.interface.js';
import type { Account } from '../../domain/account.entity.js';
import { toAccount } from './to-account.js';
import { UserModel } from './user.model.js';

const matches = (search: string): WhereOptions => ({
  [Op.or]: [
    { email: { [Op.iLike]: containsPattern(search) } },
    { phone: { [Op.iLike]: containsPattern(search.replace(/[\s.-]/g, '')) } },
    foldedContains(['last_name', 'first_name'], search),
    foldedContains(['first_name', 'last_name'], search),
  ],
});

const toWhere = ({ search, roles, isActive, createdSince, ids }: IAccountFilter): WhereOptions => ({
  [Op.and]: [
    search ? matches(search) : {},
    roles ? { role: { [Op.in]: [...roles] } } : {},
    isActive === undefined ? {} : { isActive },
    createdSince ? { createdAt: { [Op.gte]: createdSince } } : {},
    ids ? { id: { [Op.in]: [...ids] } } : {},
  ],
});

@Injectable()
export class SequelizeAccountDirectory implements IAccountDirectory {
  async search(filter: IAccountFilter, request: IAccountPageRequest): Promise<IPage<Account>> {
    const { sort, direction, page, perPage } = request;
    const { rows, count } = await UserModel.findAndCountAll({
      where: toWhere(filter),
      // The id keeps equal names in one order, so that no account is on two pages.
      order: [
        [sort, direction],
        ['id', direction],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toAccount), page, perPage, total: count };
  }

  count(filter: IAccountFilter): Promise<number> {
    return UserModel.count({ where: toWhere(filter) });
  }

  async findEmail(userId: number, transaction?: ITransaction): Promise<string | null> {
    const row = await UserModel.findByPk(userId, {
      attributes: ['email'],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row?.email ?? null;
  }

  async namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return new Map();
    const rows = await UserModel.findAll({
      attributes: ['id', 'email', 'firstName', 'lastName'],
      where: { id: { [Op.in]: ids } },
    });
    return new Map(
      rows.map(({ id, email, firstName, lastName }) => [id as number, `${firstName} ${lastName}`.trim() || email]),
    );
  }
}
