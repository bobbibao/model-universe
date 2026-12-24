import { Query } from '@nestjs/cqrs';
import type { IAccountProps } from '../../../domain/account.entity.js';
import type { IAccountPageRequest, IPage } from '../../ports/account-directory.interface.js';

export type IListedAdmin = Pick<
  IAccountProps,
  'id' | 'email' | 'firstName' | 'lastName' | 'commerceScopes' | 'isActive'
>;

/** Every admin, locked ones included, with the scopes the owner gave them. */
export class ListAdminsQuery extends Query<IPage<IListedAdmin>> {
  constructor(readonly page: Pick<IAccountPageRequest, 'page' | 'perPage'>) {
    super();
  }
}
