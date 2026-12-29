import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import { type ISaleItem, ProductsFacade } from '../../../../../catalog/products/index.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import type { IProposalProps } from '../../../domain/proposal.entity.js';
import { type IProposalRepository, PROPOSAL_REPOSITORY } from '../../ports/proposal.repository.interface.js';
import { type IProposalView, ListProposalsQuery } from './list-proposals.query.js';

const isOutdated = ({ state, change }: IProposalProps, product: ISaleItem | undefined): boolean => {
  if (state !== 'open') return false;
  return change.kind === 'stock'
    ? change.before.stock !== product?.stock
    : change.before.sellingPriceVnd !== product?.sellingPriceVnd || change.before.listPriceVnd !== product.listPriceVnd;
};

@QueryHandler(ListProposalsQuery)
export class ListProposalsHandler implements IQueryHandler<ListProposalsQuery> {
  constructor(
    @Inject(PROPOSAL_REPOSITORY) private readonly proposals: IProposalRepository,
    private readonly products: ProductsFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ states, page }: ListProposalsQuery): Promise<IPage<IProposalView>> {
    const { items, ...found } = await this.proposals.list(states, page);
    const people = items.flatMap(({ proposal, origin }) =>
      [origin.userId, proposal.props.decidedByUserId ?? []].flat(),
    );
    const [products, names] = await Promise.all([
      this.products.findSaleItems(items.map(({ proposal }) => proposal.props.productId)),
      this.identity.namesOf([...new Set(people)]),
    ]);
    const nameOf = (userId: number): string => names.get(userId) ?? `#${userId}`;
    return {
      ...found,
      items: items.map(({ proposal: { props }, origin }) => {
        const { id, changeId, productId, change, why, state, createdAt, decidedAt, decidedByUserId } = props;
        const product = products.get(productId);
        return {
          ...{ id, changeId, productId, change, why, state, createdAt, decidedAt },
          productName: product?.name ?? `#${productId}`,
          sku: product?.sku ?? '',
          application: origin.application,
          proposedFor: nameOf(origin.userId),
          decidedBy: decidedByUserId === null ? null : nameOf(decidedByUserId),
          isOutdated: isOutdated(props, product),
        };
      }),
    };
  }
}
