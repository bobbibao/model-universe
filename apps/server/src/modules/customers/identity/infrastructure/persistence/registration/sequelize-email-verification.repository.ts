import { Injectable } from '@nestjs/common';
import { type FindOptions, Op, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IEmailVerification,
  IEmailVerificationRepository,
  INewEmailVerification,
  VerificationPurpose,
} from '../../../application/registration/ports/email-verification.repository.interface.js';
import { EmailVerificationModel } from './email-verification.model.js';

const toVerification = (row: EmailVerificationModel | null): IEmailVerification | null =>
  row && {
    id: row.id as number,
    email: row.email,
    purpose: row.purpose,
    secretHash: row.otpHash,
    sentAt: row.createdAt as Date,
    expiresAt: row.expiresAt,
  };

@Injectable()
export class SequelizeEmailVerificationRepository implements IEmailVerificationRepository {
  constructor(private readonly sequelize: Sequelize) {}

  find(email: string, purpose: VerificationPurpose): Promise<IEmailVerification | null> {
    return this.findLatest(email, purpose);
  }

  async lock(
    email: string,
    purpose: VerificationPurpose,
    transaction: ITransaction,
  ): Promise<IEmailVerification | null> {
    const options = { transaction: toSequelizeTransaction(transaction) };
    await this.sequelize.query('SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))', {
      replacements: { key: `email-verification:${purpose}:${email}` },
      ...options,
    });
    return this.findLatest(email, purpose, options);
  }

  async replace(
    { email, purpose, secretHash, expiresAt }: INewEmailVerification,
    transaction: ITransaction,
  ): Promise<number> {
    const options = { transaction: toSequelizeTransaction(transaction) };
    await EmailVerificationModel.destroy({ where: { email, purpose }, ...options });
    const row = await EmailVerificationModel.create({ email, purpose, otpHash: secretHash, expiresAt }, options);
    return row.id as number;
  }

  async remove(id: number, transaction?: ITransaction): Promise<void> {
    await EmailVerificationModel.destroy({
      where: { id },
      ...(transaction && { transaction: toSequelizeTransaction(transaction) }),
    });
  }

  async takeAttempt(id: number, maxAttempts: number): Promise<boolean> {
    const [taken] = await EmailVerificationModel.update(
      { attempts: this.sequelize.literal('attempts + 1') },
      { where: { id, attempts: { [Op.lt]: maxAttempts } } },
    );
    return taken === 1;
  }

  async allowSignUp(id: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await EmailVerificationModel.update(
      {
        attempts: this.sequelize.literal('greatest(attempts - 1, 0)'),
        verifiedAt: new Date(),
        signUpTokenHash: tokenHash,
        signUpExpiresAt: expiresAt,
      },
      { where: { id } },
    );
  }

  lockBySignUpToken(tokenHash: string, transaction: ITransaction): Promise<IEmailVerification | null> {
    return this.lockOne(
      { purpose: 'REGISTER', signUpTokenHash: tokenHash, signUpExpiresAt: { [Op.gt]: new Date() } },
      transaction,
    );
  }

  lockByResetToken(tokenHash: string, transaction: ITransaction): Promise<IEmailVerification | null> {
    return this.lockOne(
      { purpose: 'RESET_PASSWORD', otpHash: tokenHash, expiresAt: { [Op.gt]: new Date() } },
      transaction,
    );
  }

  private async findLatest(email: string, purpose: VerificationPurpose, options: FindOptions = {}) {
    return toVerification(
      await EmailVerificationModel.findOne({ ...options, where: { email, purpose }, order: [['createdAt', 'DESC']] }),
    );
  }

  private async lockOne(where: WhereOptions, transaction: ITransaction): Promise<IEmailVerification | null> {
    return toVerification(
      await EmailVerificationModel.findOne({ where, lock: true, transaction: toSequelizeTransaction(transaction) }),
    );
  }
}
