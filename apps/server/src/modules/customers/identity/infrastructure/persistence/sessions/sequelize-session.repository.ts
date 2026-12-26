import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IActiveSession,
  INewSession,
  ISessionRepository,
} from '../../../application/sessions/ports/session.repository.interface.js';
import type { SessionAudience } from '../../../domain/sessions/session.policy.js';
import { SessionModel } from './session.model.js';
import { toAccount } from '../accounts/to-account.js';
import { UserModel } from '../accounts/user.model.js';

@Injectable()
export class SequelizeSessionRepository implements ISessionRepository {
  async add(session: INewSession): Promise<void> {
    await SessionModel.create({ ...session });
  }

  async find(tokenHash: string, audience: SessionAudience): Promise<IActiveSession | null> {
    const session = await SessionModel.findOne({
      where: { tokenHash, audience, expiresAt: { [Op.gt]: new Date() } },
      include: [{ model: UserModel, required: true, where: { isActive: true } }],
    });
    if (session?.sessionVersion !== session?.user.sessionVersion) return null;
    return session && { account: toAccount(session.user), steppedUpAt: session.stepUpAt };
  }

  async stepUp(tokenHash: string, steppedUpAt: Date): Promise<void> {
    await SessionModel.update({ stepUpAt: steppedUpAt }, { where: { tokenHash } });
  }

  async keepWhenOthersEnd(
    tokenHashes: readonly string[],
    { userId, sessionVersion }: Pick<INewSession, 'sessionVersion' | 'userId'>,
    transaction: ITransaction,
  ): Promise<void> {
    await SessionModel.update(
      { sessionVersion: sessionVersion + 1 },
      {
        where: { tokenHash: { [Op.in]: [...tokenHashes] }, userId, sessionVersion },
        transaction: toSequelizeTransaction(transaction),
      },
    );
  }

  async remove(tokenHash: string): Promise<void> {
    await SessionModel.destroy({ where: { tokenHash } });
  }

  async removeExpired(): Promise<void> {
    await SessionModel.destroy({ where: { expiresAt: { [Op.lte]: new Date() } } });
  }
}
