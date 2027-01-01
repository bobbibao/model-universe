import { Query } from '@nestjs/cqrs';

/** All that everybody may know about a seller. */
export interface ISellerView {
  readonly id: number;
  readonly displayName: string;
}

export class GetSellerQuery extends Query<ISellerView> {
  constructor(readonly partnerId: number) {
    super();
  }
}
