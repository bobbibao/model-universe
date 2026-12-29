import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import type { IConnectedApplication } from '../../../connections/index.js';
import type { ChangeKind, INewProductChange, IProductChange } from '../../domain/product-change.js';
import {
  type IProductChangeRepository,
  PRODUCT_CHANGE_REPOSITORY,
} from '../ports/product-change.repository.interface.js';

/** Who asks for a change, and the key they gave it. */
export interface IRequester {
  readonly by: Pick<IConnectedApplication, 'application' | 'connectionId' | 'userId'>;
  readonly key: string;
}

export interface IChangeRequest extends IRequester {
  readonly kind: ChangeKind;
  /** Everything that was asked: another question needs another key. */
  readonly input: object;
}

type DoneChange = Pick<INewProductChange, 'after' | 'before' | 'productId'> &
  Partial<Pick<INewProductChange, 'contentVersion' | 'undoesId'>>;

export interface IRecordedChange extends IProductChange {
  /** The answer to a key that came before. Nothing changed a second time. */
  readonly isRepeated: boolean;
}

const digestOf = ({ kind, input }: IChangeRequest): string =>
  createHash('sha256')
    .update(JSON.stringify([kind, input]))
    .digest('hex');

/** Runs each change once and keeps what it was, all in one transaction: the change, its record and the audit log. */
@Injectable()
export class ChangeRecorder {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PRODUCT_CHANGE_REPOSITORY) private readonly changes: IProductChangeRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  /** For work that has to be done before the transaction; `once` looks again. */
  async findRepeated(request: IChangeRequest, transaction?: ITransaction): Promise<IRecordedChange | null> {
    const known = await this.changes.findByKey(request.by.connectionId, request.key, transaction);
    if (known && known.requestDigest !== digestOf(request))
      throw new ConflictError('This idempotencyKey was used for something else. Take a new one.', {
        reason: 'KEY_REUSED',
      });
    return known && { ...known, isRepeated: true };
  }

  /** `whenRecorded` belongs to the change too: when it fails, nothing happened. */
  once(
    request: IChangeRequest,
    change: (transaction: ITransaction) => Promise<DoneChange>,
    whenRecorded?: (changeId: number, transaction: ITransaction) => Promise<void>,
  ): Promise<IRecordedChange> {
    const { by, key: requestKey, kind } = request;
    const { connectionId, application, userId } = by;
    return this.unitOfWork.run(async (transaction) => {
      await this.changes.lockKey(connectionId, requestKey, transaction);
      const repeated = await this.findRepeated(request, transaction);
      if (repeated) return repeated;

      const done = await change(transaction);
      const recorded = await this.changes.add(
        {
          ...{ contentVersion: null, undoesId: null, ...done },
          ...{ connectionId, application, userId, requestKey, requestDigest: digestOf(request), kind },
          createdAt: new Date(),
        },
        transaction,
      );
      await whenRecorded?.(recorded.id, transaction);
      await this.auditLog.record(
        {
          ...{ actorUserId: userId, action: `adminMcp.${kind}`, entityType: 'product', entityId: recorded.productId },
          details: { application, connectionId, changeId: recorded.id, undoesId: recorded.undoesId },
        },
        transaction,
      );
      return { ...recorded, isRepeated: false };
    });
  }
}
