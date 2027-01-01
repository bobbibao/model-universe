import type { IActor } from '#platform/auth/actor.interface.js';
import { type Permission, permissionRefusal } from '#platform/auth/permissions.js';
import type { IPartRights } from '../policies/part-sheet.js';

/** The person behind a request, with what they may see and change. */
export interface IPartUser extends IPartRights {
  readonly userId: number;
  readonly maySeeCosts: boolean;
}

export const partUserOf = (actor: IActor): IPartUser => {
  const may = (permission: Permission): boolean => permissionRefusal(actor, permission) === null;
  return {
    userId: actor.userId,
    isManager: may('parts:manage'),
    isWarehouse: may('parts:stock'),
    maySeeCosts: may('parts:read-costs'),
  };
};
