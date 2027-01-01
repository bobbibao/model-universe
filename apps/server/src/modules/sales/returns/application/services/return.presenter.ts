import { Inject, Injectable } from '@nestjs/common';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import type { IOrder } from '../../../orders/index.js';
import type { ReturnRequest } from '../../domain/return.entity.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../ports/return.repository.interface.js';
import { type IReturnEvidenceStore, RETURN_EVIDENCE_STORE } from '../ports/return-evidence.store.interface.js';
import { type IReturnCustomer, type IReturnDetailView, toEventView, toReturnView } from '../queries/return.view.js';

@Injectable()
export class ReturnPresenter {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(RETURN_EVIDENCE_STORE) private readonly evidence: IReturnEvidenceStore,
    private readonly identity: IdentityFacade,
  ) {}

  async detail(request: ReturnRequest, order: IOrder): Promise<IReturnDetailView> {
    const { id } = request.props;
    const [evidence, events] = await Promise.all([this.evidence.list(id), this.returns.listEvents([id])]);
    return { ...toReturnView(request, order), evidence, events: events.map(toEventView) };
  }

  async customers(userIds: readonly number[]): Promise<ReadonlyMap<number, IReturnCustomer>> {
    const contacts = await this.identity.contactsOf([...new Set(userIds)]);
    return new Map([...contacts].map(([id, { name, email, phone }]) => [id, { id, name, email, phone }]));
  }
}
