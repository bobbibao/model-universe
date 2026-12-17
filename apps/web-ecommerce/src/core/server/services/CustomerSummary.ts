import { Op, Transaction } from 'sequelize';
import UserModel from '../database/internal/models/User.Model';

/** What staff need to recognise and reach a customer on a service queue: never more than name and contact. */
export type CustomerSummary = { id: number; name: string; email: string; phone: string | null };

export const customerOf = (user: UserModel): CustomerSummary => ({
  id: user.id,
  name: `${user.lastName ?? ''} ${user.firstName ?? ''}`.trim() || user.email,
  email: user.email,
  phone: user.phone || null,
});

/** Customers keyed by id, for staff lists that otherwise only carry a user id. */
export async function customersById(
  ids: Array<number | null | undefined>,
  transaction?: Transaction,
): Promise<Record<number, CustomerSummary>> {
  const unique = [...new Set(ids.filter((id): id is number => Number.isInteger(id)))];
  if (!unique.length) return {};
  const users = await UserModel.findAll({ where: { id: { [Op.in]: unique } }, transaction });
  return Object.fromEntries(users.map((user) => [user.id, customerOf(user)]));
}
