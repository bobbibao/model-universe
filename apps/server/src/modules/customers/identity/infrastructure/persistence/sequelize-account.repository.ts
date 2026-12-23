import { Injectable } from '@nestjs/common';
import type { IAccountRepository, ICredentials } from '../../application/ports/account.repository.interface.js';
import { toAccount } from './to-account.js';
import { UserModel } from './user.model.js';

@Injectable()
export class SequelizeAccountRepository implements IAccountRepository {
  async findCredentials(email: string): Promise<ICredentials | null> {
    const row = await UserModel.findOne({ where: { email } });
    return row && { account: toAccount(row), passwordHash: row.passwordHash, sessionVersion: row.sessionVersion };
  }
}
