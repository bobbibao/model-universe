import { Query } from '@nestjs/cqrs';

/** A link that reads the file for a minute. */
export class GetFileLinkQuery extends Query<string> {
  constructor(
    readonly fileId: number,
    readonly reader: { readonly userId: number; readonly isAdmin: boolean },
  ) {
    super();
  }
}
