import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ISecondFactorRepository } from '../../../application/second-factor/ports/second-factor.repository.interface.js';
import { SecondFactor } from '../../../domain/second-factor/second-factor.entity.js';
import { SecretCipher } from '../../crypto/secret.cipher.js';
import { SecondFactorModel } from './second-factor.model.js';

const contextOf = (userId: number) => `second-factor:${userId}`;

@Injectable()
export class SequelizeSecondFactorRepository implements ISecondFactorRepository {
  constructor(private readonly cipher: SecretCipher) {}

  async hasEnabled(userId: number): Promise<boolean> {
    return (await SecondFactorModel.count({ where: { userId, secret: { [Op.ne]: null } } })) > 0;
  }

  async lock(userId: number, transaction: ITransaction): Promise<SecondFactor> {
    const options = { transaction: toSequelizeTransaction(transaction) };
    // Adding the row first makes two first setups wait for each other.
    await SecondFactorModel.bulkCreate([{ userId }], { ...options, ignoreDuplicates: true });
    const row = await SecondFactorModel.findByPk(userId, { ...options, lock: true, rejectOnEmpty: true });
    const { secret, pendingSecret, lastTimeStep, recoveryCodeHashes } = row;
    return SecondFactor.restore({
      userId,
      secret: secret && this.cipher.decrypt(secret, contextOf(userId)),
      pendingSecret: pendingSecret && this.cipher.decrypt(pendingSecret, contextOf(userId)),
      lastTimeStep,
      recoveryCodeHashes,
    });
  }

  async save({ props }: SecondFactor, transaction: ITransaction): Promise<void> {
    const { userId, secret, pendingSecret, lastTimeStep, recoveryCodeHashes } = props;
    await SecondFactorModel.update(
      {
        secret: secret && this.cipher.encrypt(secret, contextOf(userId)),
        pendingSecret: pendingSecret && this.cipher.encrypt(pendingSecret, contextOf(userId)),
        lastTimeStep,
        recoveryCodeHashes,
      },
      { where: { userId }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async remove(userId: number, transaction: ITransaction): Promise<boolean> {
    const removed = await SecondFactorModel.destroy({
      where: { userId },
      transaction: toSequelizeTransaction(transaction),
    });
    return removed > 0;
  }
}
