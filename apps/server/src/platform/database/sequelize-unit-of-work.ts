import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction, IUnitOfWork } from '../../common/application/unit-of-work.interface.js';

@Injectable()
export class SequelizeUnitOfWork implements IUnitOfWork {
  constructor(private readonly sequelize: Sequelize) {}

  run<T>(work: (transaction: ITransaction) => Promise<T>): Promise<T> {
    return this.sequelize.transaction(work);
  }
}
