import { z } from 'zod';
import { ACCOUNT_SORTS } from '../../application/accounts/ports/account-directory.interface.js';
import { CUSTOMER_SEGMENTS } from '../../application/accounts/queries/list-accounts/list-accounts.query.js';
import { ACCOUNT_ROLES, ACCOUNT_SCOPES } from '../../domain/accounts/account.entity.js';
import { accountSchema } from './account-fields.js';

const pageFields = {
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(10),
};
const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), page: z.int(), perPage: z.int(), total: z.int() });

const role = z.enum(ACCOUNT_ROLES);
const status = z.enum(['active', 'blocked']);

/** `role` and `status` may be repeated: `?role=STAFF&role=ADMIN`. */
export const listAccountsSchema = z.object({
  q: z.string().trim().max(255).optional(),
  role: z.union([role, z.array(role)]).optional(),
  status: z.union([status, z.array(status)]).optional(),
  segment: z.enum(CUSTOMER_SEGMENTS).optional(),
  sort: z.enum(ACCOUNT_SORTS).default('id'),
  direction: z.enum(['asc', 'desc']).default('asc'),
  ...pageFields,
});
export type ListAccountsDto = z.output<typeof listAccountsSchema>;
export const accountPageResponseSchema = pageOf(
  accountSchema.extend({
    completedOrders: z.int().nullable(),
    lastDeliveredAt: z.iso.datetime().nullable(),
  }),
);

export const accountStatsResponseSchema = z.object({
  total: z.int(),
  new30Days: z.int(),
  purchased: z.int().nullable(),
  repeat: z.int().nullable(),
});

export const changeRoleSchema = z.object({ role });
export type ChangeRoleDto = z.output<typeof changeRoleSchema>;
export const changeStatusSchema = z.object({ isActive: z.boolean() });
export type ChangeStatusDto = z.output<typeof changeStatusSchema>;

export const listAdminsSchema = z.object(pageFields);
export type ListAdminsDto = z.output<typeof listAdminsSchema>;
export const adminPageResponseSchema = pageOf(
  accountSchema.pick({
    id: true,
    email: true,
    firstName: true,
    lastName: true,
    role: true,
    commerceScopes: true,
    isActive: true,
  }),
).extend({ canAssign: z.boolean() });

export const assignScopesSchema = z.object({
  scopes: z.array(z.enum(ACCOUNT_SCOPES)).max(10),
  reason: z.string().trim().min(1).max(1000),
});
export type AssignScopesDto = z.output<typeof assignScopesSchema>;
