import { Injectable } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { containsPattern, foldedContains } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAccountContact,
  IAccountDirectory,
  IAdminContact,
  IAccountFilter,
  IAccountPageRequest,
  IPage,
} from '../../application/accounts/account-directory.interface.js';
import { type IPublicAuthor, publicAuthor } from '../../domain/public-author.policy.js';
import type { Account } from '../../domain/account.entity.js';
import type { SessionAudience } from '../../domain/session.policy.js';
import { toAccount } from './to-account.js';
import { UserModel } from './user.model.js';

const matches = (search: string): WhereOptions => ({
  [Op.or]: [
    { email: { [Op.iLike]: containsPattern(search) } },
    ...(/[^\s.-]/.test(search) ? [{ phone: { [Op.iLike]: containsPattern(search.replace(/[\s.-]/g, '')) } }] : []),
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
export class AccountDirectory implements IAccountDirectory {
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

  async isGoogleLinked(userId: number): Promise<boolean> {
    return (await UserModel.count({ where: { id: userId, googleSubject: { [Op.ne]: null } } })) > 0;
  }

  async findEmail(userId: number, transaction?: ITransaction): Promise<string | null> {
    const row = await UserModel.findByPk(userId, {
      attributes: ['email'],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row?.email ?? null;
  }

  async findSignUpCode(userId: number): Promise<string | null> {
    const row = await UserModel.findByPk(userId, { attributes: ['referralCode'] });
    return row?.referralCode ?? null;
  }

  async listIdsByEmail(part: string): Promise<number[]> {
    const rows = await UserModel.findAll({
      attributes: ['id'],
      where: { email: { [Op.iLike]: containsPattern(part) } },
    });
    return rows.map(({ id }) => id as number);
  }

  async findSessionVersion(userId: number, audience: SessionAudience): Promise<number | null> {
    const row = await UserModel.findOne({
      attributes: ['sessionVersion'],
      where: { id: userId, isActive: true, ...(audience === 'admin' && { role: 'ADMIN' }) },
    });
    return row?.sessionVersion ?? null;
  }

  async listAdmins(transaction?: ITransaction): Promise<IAdminContact[]> {
    const rows = await UserModel.findAll({
      attributes: ['id', 'email'],
      where: { role: 'ADMIN', isActive: true },
      order: [['id', 'ASC']],
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return rows.map(({ id, email }) => ({ id: id as number, email }));
  }

  async contactsOf(
    userIds: readonly number[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, IAccountContact>> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return new Map();
    const rows = await UserModel.findAll({
      attributes: ['id', 'email', 'phone', 'firstName', 'lastName', 'isActive'],
      where: { id: { [Op.in]: ids } },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return new Map(
      rows.map(({ id, email, phone, firstName, lastName, isActive }) => [
        id as number,
        { name: `${lastName} ${firstName}`.trim() || email, email, phone: phone === '' ? null : phone, isActive },
      ]),
    );
  }

  async publicAuthorsOf(userIds: readonly number[]): Promise<ReadonlyMap<number, IPublicAuthor>> {
    const rows = await UserModel.findAll({
      attributes: ['id', 'firstName', 'lastName', 'avatar'],
      where: { id: { [Op.in]: [...new Set(userIds)] } },
    });
    return new Map(rows.map((row) => [row.id as number, publicAuthor(row)]));
  }

  async namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    return new Map([...(await this.contactsOf(userIds))].map(([id, { name }]) => [id, name]));
  }
}
