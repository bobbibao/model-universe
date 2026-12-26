import { Query } from '@nestjs/cqrs';
import type { IAccountProps } from '../../../../domain/accounts/account.entity.js';
import type { IAccountPageRequest, IPage } from '../../ports/account-directory.interface.js';

export type IListedAdmin = Pick<
  IAccountProps,
  'id' | 'email' | 'firstName' | 'lastName' | 'role' | 'commerceScopes' | 'isActive'
>;

/** Every admin and member of staff, locked ones included, with the scopes the owner gave them. */
export class ListAdminsQuery extends Query<IPage<IListedAdmin>> {
  constructor(readonly page: Pick<IAccountPageRequest, 'page' | 'perPage'>) {
    super();
  }
}
