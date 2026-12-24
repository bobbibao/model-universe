import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IStaffDirectory } from '../../application/ports/staff-directory.interface.js';

/** Reads, and never writes, the table of identity. It moves behind `IdentityFacade` when that answers names. */
@Injectable()
export class SequelizeStaffDirectory implements IStaffDirectory {
  constructor(private readonly sequelize: Sequelize) {}

  async namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    if (!userIds.length) return new Map();
    const people = await this.sequelize.query<{ id: number; name: string }>(
      `SELECT id, coalesce(nullif(trim(concat_ws(' ', first_name, last_name)), ''), email) AS name
       FROM identity."user" WHERE id IN (:userIds)`,
      { replacements: { userIds: [...new Set(userIds)] }, type: QueryTypes.SELECT },
    );
    return new Map(people.map(({ id, name }) => [id, name]));
  }
}
