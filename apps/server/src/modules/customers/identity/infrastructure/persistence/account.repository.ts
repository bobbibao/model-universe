import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAccountRepository,
  ICredentials,
  INewAccount,
} from '../../application/accounts/account.repository.interface.js';
import type { Account } from '../../domain/account.entity.js';
import { toAccount } from './to-account.js';
import { UserModel } from './user.model.js';

const toCredentials = (row: UserModel | null): ICredentials | null =>
  row && { account: toAccount(row), passwordHash: row.passwordHash, sessionVersion: row.sessionVersion };

@Injectable()
export class AccountRepository implements IAccountRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findCredentials(email: string): Promise<ICredentials | null> {
    return toCredentials(await UserModel.findOne({ where: { email } }));
  }

  async findCredentialsById(id: number): Promise<ICredentials | null> {
    return toCredentials(await UserModel.findByPk(id));
  }

  async findCredentialsByGoogleSubject(googleSubject: string): Promise<ICredentials | null> {
    return toCredentials(await UserModel.findOne({ where: { googleSubject } }));
  }

  async add(account: INewAccount, transaction: ITransaction): Promise<Account | null> {
    const [row] = await UserModel.bulkCreate([{ ...account }], {
      ignoreDuplicates: true,
      transaction: toSequelizeTransaction(transaction),
    });
    // PostgreSQL gives a skipped row no id.
    return row?.id ? toAccount(row) : null;
  }

  async hasAdmin(): Promise<boolean> {
    return (await UserModel.count({ where: { role: 'ADMIN' } })) > 0;
  }

  async endSessions(id: number, transaction: ITransaction): Promise<void> {
    await UserModel.update(
      { sessionVersion: this.sequelize.literal('session_version + 1') },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async linkGoogleSubject(id: number, googleSubject: string): Promise<void> {
    await UserModel.update({ googleSubject }, { where: { id, googleSubject: null } });
  }

  async changePassword(id: number, passwordHash: string, transaction: ITransaction): Promise<void> {
    await UserModel.update({ passwordHash }, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async resetPassword(email: string, passwordHash: string, transaction: ITransaction): Promise<boolean> {
    const [changed] = await UserModel.update(
      { passwordHash, sessionVersion: this.sequelize.literal('session_version + 1') },
      { where: { email, isActive: true }, transaction: toSequelizeTransaction(transaction) },
    );
    return changed === 1;
  }

  async lockById(id: number, transaction: ITransaction): Promise<Account | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    // Weaker than FOR UPDATE, which would wait for every open transaction that added a row of this user: two orders of
    // one customer at the same moment would wait for each other.
    const row = await UserModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.NO_KEY_UPDATE });
    return row && toAccount(row);
  }

  async save({ props }: Account, transaction: ITransaction): Promise<Account> {
    const { id, firstName, lastName, phone, address, gender, birthDate, role, commerceScopes, isActive } = props;
    const [, [row]] = await UserModel.update(
      { firstName, lastName, phone, address, gender, birthDate, role, commerceScopes, isActive },
      { where: { id }, returning: true, transaction: toSequelizeTransaction(transaction) },
    );
    if (!row) throw new Error(`Account ${id} does not exist.`);
    return toAccount(row);
  }
}
