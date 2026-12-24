import { Query } from '@nestjs/cqrs';

/** The address of a product photo as a post or an ad shows it. */
export class GetPostedPhotoQuery extends Query<string> {
  constructor(
    readonly productId: number,
    readonly photoUrl: string,
  ) {
    super();
  }
}
