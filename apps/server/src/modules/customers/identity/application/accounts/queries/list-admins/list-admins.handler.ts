import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ACCOUNT_DIRECTORY, type IAccountDirectory, type IPage } from '../../ports/account-directory.interface.js';
import { type IListedAdmin, ListAdminsQuery } from './list-admins.query.js';

@QueryHandler(ListAdminsQuery)
export class ListAdminsHandler implements IQueryHandler<ListAdminsQuery> {
  constructor(@Inject(ACCOUNT_DIRECTORY) private readonly directory: IAccountDirectory) {}

  async execute({ page }: ListAdminsQuery): Promise<IPage<IListedAdmin>> {
    const found = await this.directory.search({ roles: ['ADMIN', 'STAFF'] }, { ...page, sort: 'id', direction: 'asc' });
    return {
      ...found,
      items: found.items.map(({ props: { id, email, firstName, lastName, role, commerceScopes, isActive } }) => ({
        id,
        email,
        firstName,
        lastName,
        role,
        commerceScopes,
        isActive,
      })),
    };
  }
}
